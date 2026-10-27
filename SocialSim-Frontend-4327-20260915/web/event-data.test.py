#!/usr/bin/env python3
"""Source reconciliation, privacy boundary, and repeatability checks."""

import csv
import hashlib
import importlib.util
import json
import re
import sys
import unittest
from collections import Counter, defaultdict
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
SOURCE = HERE / 'source-input' / 'export'
OUTPUT = HERE / 'data' / 'event-study.json'
spec = importlib.util.spec_from_file_location('event_data_builder', HERE / 'build-event-data.py')
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


@unittest.skipUnless(all((SOURCE / name).is_file() for name in builder.FILE_ROLES),
                     'Source exports are not bundled into the public demo; place them in source-input/export to reconcile originals')
class EventDataTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.payload = OUTPUT.read_bytes()
        cls.data = json.loads(cls.payload)
        cls.csv = {}
        for name in ['posts.csv', 'comments.csv', 'history_posts.csv', 'users.csv', 'cross_group_users.csv']:
            with (SOURCE / name).open(encoding='utf-8-sig', newline='') as stream:
                cls.csv[name] = list(csv.DictReader(stream))
        cls.records = {row['id']: row for row in cls.data['records']}
        cls.accounts = {row['id']: row for row in cls.data['accounts']}

    def test_expected_sample_population_and_missing_annotation(self):
        self.assertEqual(self.data['counts'], {
            'eventPosts': 1632, 'comments': 7229, 'eventRecords': 8861,
            'allAccounts': 6791, 'groupedAccounts': 5609,
            'crossGroupAccounts': 148, 'selectedAccounts': 50,
            'selectedEventRecords': 280, 'historyPosts': 1402,
            'historyAccounts': 28, 'annotationRecords': 1682,
            'annotatedRecords': 0,
        })
        self.assertEqual(self.data['annotation'], {
            'total': 1682, 'completed': 0, 'selectedAccounts': 50,
            'selectedWithHistory': 28, 'selectedWithoutHistory': 22,
        })
        self.assertEqual(Counter(row['kind'] for row in self.records.values()), {
            'post': 1632, 'comment': 7229, 'history_post': 1402,
        })
        self.assertEqual(len(self.records), len(self.data['records']))
        self.assertEqual(len(self.accounts), len(self.data['accounts']))
        self.assertEqual(self.data['source']['exportedAt'], '2026-09-14')

    def test_metadata_only_schema_and_no_source_identifiers(self):
        expected_record_fields = {
            'id', 'kind', 'accountId', 'at', 'postId', 'rootCommentId',
            'groups', 'history', 'truncated', 'timePrecision', 'source',
        }
        expected_account_fields = {
            'id', 'groups', 'selected', 'posts', 'comments', 'activeDays',
            'historyPosts', 'firstAt', 'lastAt',
        }
        for row in self.records.values():
            self.assertEqual(set(row), expected_record_fields)
            self.assertEqual(set(row['source']), {'file', 'row'})
            self.assertRegex(row['id'], r'^[PCH]\d{5}$')
            self.assertRegex(row['accountId'], r'^A\d{4}$')
        for row in self.accounts.values():
            self.assertEqual(set(row), expected_account_fields)
            self.assertRegex(row['id'], r'^A\d{4}$')
        forbidden = {
            'user_id', 'user_key', 'screen_name', 'text', 'text_html',
            'url', 'raw_path', 'repost_context', 'post_context',
            'root_context', 'reply_context', 'repost_of',
        }
        scalar_strings = set()

        def walk(node):
            if isinstance(node, dict):
                self.assertFalse(forbidden & node.keys())
                for value in node.values():
                    walk(value)
            elif isinstance(node, list):
                for value in node:
                    walk(value)
            elif isinstance(node, str):
                scalar_strings.add(node)

        walk(self.data)
        self.assertNotIn('http://', self.payload.decode('utf-8'))
        self.assertNotIn('https://', self.payload.decode('utf-8'))
        self.assertNotIn('/Users/', self.payload.decode('utf-8'))
        source_identifiers = {
            row[field] for rows in self.csv.values() for row in rows
            for field in ['id', 'user_id', 'user_key', 'url', 'raw_path']
            if row.get(field)
        }
        self.assertFalse(source_identifiers & scalar_strings)

    def test_every_record_traces_to_original_csv_and_shared_account(self):
        source_to_local_account = {}
        source_to_local_record = {}
        for record in self.records.values():
            source = record['source']
            original = self.csv[source['file']][source['row'] - 2]
            self.assertEqual(record['at'], original['created_at'])
            self.assertEqual(record['timePrecision'], original['time_precision'])
            self.assertEqual(record['truncated'], original['text_truncated'] == 'True')
            self.assertEqual(record['groups'], json.loads(original['topic_groups']))
            self.assertEqual(record['history'], source['file'] == 'history_posts.csv')
            key = original['user_key']
            self.assertEqual(source_to_local_account.setdefault(key, record['accountId']), record['accountId'])
            source_to_local_record[(original['kind'], original['id'])] = record['id']
        self.assertEqual(len(set(source_to_local_account.values())), len(source_to_local_account))
        for record in self.records.values():
            original = self.csv[record['source']['file']][record['source']['row'] - 2]
            self.assertEqual(record['postId'], source_to_local_record[('post', original['post_id'])])
            root = original['root_comment_id']
            self.assertEqual(record['rootCommentId'], source_to_local_record[('comment', root)] if root else None)
        source_selected = {row['user_key'] for row in self.csv['users.csv'] if row['selected'] == 'True'}
        self.assertEqual(
            {source_to_local_account[key] for key in source_selected},
            {row['id'] for row in self.accounts.values() if row['selected']},
        )

    def test_aggregates_reconcile_without_double_counting_groups_or_history(self):
        event_records = [row for row in self.records.values() if not row['history']]
        history_records = [row for row in self.records.values() if row['history']]
        by_account = defaultdict(list)
        for record in event_records:
            by_account[record['accountId']].append(record)
        history_counts = Counter(row['accountId'] for row in history_records)
        for account_id, rows in by_account.items():
            account = self.accounts[account_id]
            self.assertEqual(account['posts'], sum(row['kind'] == 'post' for row in rows))
            self.assertEqual(account['comments'], sum(row['kind'] == 'comment' for row in rows))
            self.assertEqual(account['activeDays'], len({row['at'][:10] for row in rows}))
            self.assertEqual(account['groups'], sorted({group for row in rows for group in row['groups']}))
            self.assertEqual(account['historyPosts'], history_counts[account_id])
            self.assertEqual(account['firstAt'], min(row['at'] for row in rows))
            self.assertEqual(account['lastAt'], max(row['at'] for row in rows))
        self.assertEqual(sum(row['records'] for row in self.data['daily']), len(event_records))
        for day in self.data['daily']:
            rows = [row for row in event_records if row['at'].startswith(day['date'])]
            self.assertEqual(day['records'], len(rows))
            self.assertEqual(day['accounts'], len({row['accountId'] for row in rows}))
            for group_id, totals in day['byGroup'].items():
                group_rows = [row for row in rows if group_id in row['groups']]
                self.assertEqual(totals['records'], len(group_rows))
                self.assertEqual(totals['posts'], sum(row['kind'] == 'post' for row in group_rows))
                self.assertEqual(totals['comments'], sum(row['kind'] == 'comment' for row in group_rows))
                self.assertEqual(totals['accounts'], len({row['accountId'] for row in group_rows}))
        self.assertEqual(sum(len(row['groups']) > 1 for row in event_records), 105)
        self.assertEqual(sum(not row['groups'] for row in event_records), 1829)
        for group in self.data['groups']:
            rows = [row for row in event_records if group['id'] in row['groups']]
            self.assertEqual(group['records'], len(rows))
            self.assertEqual(group['accounts'], len({row['accountId'] for row in rows}))
        self.assertEqual(self.data['timeRange'], {
            'start': '2026-09-03T21:27:53+08:00',
            'end': '2026-09-12T23:03:16+08:00',
        })
        self.assertEqual(self.data['historyRange'], {
            'start': '2026-08-04T00:06:20+08:00',
            'end': '2026-09-02T23:51:13+08:00',
        })

    def test_thread_relations_and_partial_coverage_are_preserved(self):
        comments = [row for row in self.records.values() if row['kind'] == 'comment']
        for comment in comments:
            post = self.records[comment['postId']]
            self.assertEqual(post['kind'], 'post')
            self.assertGreaterEqual(comment['at'], post['at'])
            self.assertEqual(comment['groups'], post['groups'])
            if comment['rootCommentId']:
                root = self.records[comment['rootCommentId']]
                self.assertEqual(root['kind'], 'comment')
                self.assertEqual(root['postId'], comment['postId'])
                self.assertGreaterEqual(comment['at'], root['at'])
        quality = self.data['quality']
        self.assertEqual(quality['rootThreadLinks'], 2328)
        self.assertEqual(quality['directReplyLinks'], 0)
        self.assertEqual(quality['postsWithComments'], len({row['postId'] for row in comments}))
        self.assertEqual(quality['postsWithComments'], 397)
        self.assertEqual(quality['postsWithoutComments'], 1235)
        self.assertEqual(quality['declaredComments'], 61028)
        self.assertEqual(quality['capturedComments'], len(comments))
        self.assertFalse(quality['sourceComplete'])

    def test_manifest_read_only_rebuild_and_byte_repeatability(self):
        before = {entry['name']: digest(SOURCE / entry['name']) for entry in self.data['source']['files']}
        for entry in self.data['source']['files']:
            self.assertEqual(entry['sha256'], before[entry['name']])
            if entry['name'].endswith('.csv'):
                self.assertEqual(entry['rows'], len(self.csv[entry['name']]))
        rebuilt = builder.serialized(builder.build(SOURCE))
        self.assertEqual(rebuilt, self.payload)
        self.assertEqual(before, {name: digest(SOURCE / name) for name in before})
        self.assertLess(len(self.payload), 5_000_000)


if __name__ == '__main__':
    unittest.main(verbosity=2)
