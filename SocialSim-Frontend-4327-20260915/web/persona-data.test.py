"""Data contract and source-reconciliation tests for the imported persona runs."""

import hashlib
import importlib.util
import json
import re
import unittest
from collections import Counter
from pathlib import Path


ROOT = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location('persona_builder', ROOT / 'build-persona-data.py')
BUILDER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(BUILDER)


class PersonaDataTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.study = json.loads((ROOT / 'data' / 'persona-study.json').read_text(encoding='utf-8'))
        cls.runs = {run['id']: run for run in cls.study['runs']}

    def test_expected_counts_and_honest_run_status(self):
        self.assertEqual(self.study['schemaVersion'], 1)
        self.assertEqual([p['id'] for p in self.study['participants']], list('ABCDEFGHIJKL'))
        expected = {'profile': (144, 72, 12, 12, 0, 0, 'complete'), 'control': (132, 60, 11, 10, 12, 12, 'partial')}
        fields = ['expressionCount', 'stateCount', 'maxExpressionRound', 'maxStateRound', 'errorCount', 'pendingCount']
        for key, values in expected.items():
            run = self.runs[key]
            self.assertEqual(tuple(run['summary'][field] for field in fields) + (run['status'],), values)
            self.assertEqual(run['usesPersona'], key == 'profile')

    def test_explicit_mapping_selects_twelve_of_fifty_accounts(self):
        observation = json.loads((ROOT / 'data' / 'event-study.json').read_text(encoding='utf-8'))
        accounts = {p['id']: p for p in observation['accounts']}
        self.assertEqual(self.study['source']['linkage']['selectedObservationAccounts'], 50)
        self.assertEqual(self.study['source']['linkage']['matchedParticipants'], 12)
        self.assertEqual(self.study['source']['linkage']['annotationRecordsForParticipants'], 709)
        self.assertEqual([p['sourceAnnotationCount'] for p in self.study['participants']], [71, 13, 32, 133, 39, 119, 114, 37, 33, 4, 12, 102])
        for person in self.study['participants']:
            self.assertTrue(accounts[person['sourceAccountId']]['selected'])
        self.assertEqual(len({p['sourceAccountId'] for p in self.study['participants']}), 12)

    def test_profiles_are_input_descriptions_not_invented_demographics(self):
        self.assertEqual([p['validIndicatorCount'] for p in self.study['participants']], [7, 8, 4, 3, 4, 4, 5, 6, 4, 2, 2, 2])
        for person in self.study['participants']:
            self.assertIsNone(person['age'])
            self.assertIsNone(person['region'])
            self.assertEqual(len(person['indicators']), person['validIndicatorCount'])
            self.assertTrue(person['profile'])

    def test_sparse_checkpoints_and_previous_state_chain(self):
        for run in self.runs.values():
            checkpoints = [2, 4, 6, 8, 10, 12] if run['id'] == 'profile' else [2, 4, 6, 8, 10]
            for person in run['participants']:
                self.assertEqual(person['initialState'], '')
                self.assertEqual([u['round'] for u in person['updates']], checkpoints)
                self.assertEqual(person['finalState'], person['updates'][-1]['text'])
                previous = ''
                for update in person['updates']:
                    self.assertEqual(update['previousState'], previous)
                    self.assertTrue(update['text'])
                    self.assertTrue(update['at'].endswith('+08:00'))
                    self.assertTrue(set(update['stimulusIds']).issubset({'S1', 'S2', 'S3', 'S4'}))
                    previous = update['text']

    def test_expression_grid_and_links(self):
        for run in self.runs.values():
            per_person = Counter(e['participantId'] for e in run['expressions'])
            self.assertEqual(set(per_person.values()), {run['summary']['maxExpressionRound']})
            self.assertEqual(len(per_person), 12)
            self.assertEqual(len({e['id'] for e in run['expressions']}), len(run['expressions']))
            for expression in run['expressions']:
                self.assertEqual(expression['kind'], 'comment')
                self.assertIn(expression['stimulusId'], {'S1', 'S2', 'S3', 'S4'})
                self.assertRegex(expression['textHash'], r'^[a-f0-9]{64}$')
                self.assertGreaterEqual(expression['sourceLine'], 1)
                self.assertNotIn('quoted_context', expression)

    def test_shared_window_uses_original_text_hashes(self):
        self.assertEqual(self.study['comparison']['expressionRounds'], [1, 11])
        self.assertEqual(self.study['comparison']['stateRounds'], [2, 4, 6, 8, 10])
        for row in self.study['comparison']['runs']:
            expr = [e for e in self.runs[row['runId']]['expressions'] if e['round'] <= 11]
            distinct = len({e['textHash'] for e in expr})
            self.assertEqual(len(expr), 132)
            self.assertEqual(distinct, 41 if row['runId'] == 'profile' else 52)
            self.assertEqual(row['distinctTextCount'], distinct)
            self.assertEqual(row['duplicateCount'], len(expr) - distinct)
            self.assertAlmostEqual(row['duplicateRate'], (len(expr) - distinct) / len(expr))
            self.assertEqual(row['stateCount'], 60)

    def test_target_counts_do_not_claim_complete_exposure(self):
        expected = {'profile': [3, 2, 13, 114], 'control': [3, 2, 115, 12]}
        for row in self.study['comparison']['runs']:
            self.assertEqual([x['count'] for x in row['targetCounts']], expected[row['runId']])
        self.assertIn('不代表完整曝光', self.study['comparison']['targetMeaning'])

    def test_control_error_is_retained_without_sensitive_trace_or_fake_completion(self):
        for person in self.runs['control']['participants']:
            self.assertEqual(person['pendingCount'], 1)
            self.assertEqual(len(person['errors']), 1)
            error = person['errors'][0]
            self.assertEqual((error['stage'], error['step'], error['type']), ('interaction', 12, 'BadRequestError'))
            self.assertIn('未说明长度单位', error['message'])
            self.assertNotIn('tid:', error['message'])
            self.assertNotIn('pending_experiences', person)

    def test_stimuli_are_authored_summaries_of_unverified_synthetic_input(self):
        self.assertEqual(len(self.study['stimuli']), 4)
        for stimulus in self.study['stimuli']:
            self.assertEqual(stimulus['sourceType'], 'synthetic_news_not_verified_reporting')
            self.assertRegex(stimulus['sourceHash'], r'^[a-f0-9]{64}$')
            self.assertIn('合成', stimulus['text'])
        self.assertIn('不是数字参与者的真实经历', self.study['stimuli'][2]['text'])

    def test_no_source_ids_names_or_local_paths_in_public_payload(self):
        serialized = json.dumps(self.study, ensure_ascii=False)
        self.assertNotRegex(serialized, r'https?://|[A-Z]:\\|source_file|user_key|user_id|quoted_context')
        for original_name in BUILDER.NAME_REPLACEMENTS:
            self.assertNotIn(original_name, serialized)
        self.assertTrue(self.study['quality']['numericStateFieldsUnchanged'])
        self.assertIn('不能画成心态改善曲线', self.study['quality']['notes'][0])
        self.assertIn('不是问卷后测', self.study['quality']['notes'][1])

    def test_manifest_supports_reconciliation_without_exposing_windows_path(self):
        files = self.study['source']['files']
        self.assertEqual(len(files), 10)
        self.assertEqual(len(self.study['source']['archives']), 2)
        self.assertEqual({row['file'] for row in files}, set(BUILDER.FILES))
        for row in files:
            self.assertRegex(row['sha256'], r'^[a-f0-9]{64}$')
            self.assertGreater(row['rows'], 0)

    @unittest.skipUnless(BUILDER.DEFAULT_PROFILE.is_file() and BUILDER.DEFAULT_CONTROL.is_file()
                         and all((BUILDER.DEFAULT_EXPORT / name).is_file() for name in ('users.csv', 'timeline.jsonl', 'annotation_input.jsonl')),
                         'Source archives/export are not bundled into the public demo; place them in source-input to reconcile originals')
    def test_deterministic_build_reconciles_originals_and_does_not_change_them(self):
        paths = [BUILDER.DEFAULT_PROFILE, BUILDER.DEFAULT_CONTROL]
        before = {path: hashlib.sha256(path.read_bytes()).hexdigest() for path in paths}
        rebuilt = BUILDER.build()
        self.assertEqual(rebuilt, self.study)
        self.assertEqual(before, {path: hashlib.sha256(path.read_bytes()).hexdigest() for path in paths})
        raw, _ = BUILDER.load_archive(BUILDER.DEFAULT_PROFILE, 'profile')
        first = raw['generated_expressions.jsonl'][0]
        self.assertEqual(self.runs['profile']['expressions'][0]['textHash'], hashlib.sha256(first['text'].encode()).hexdigest())
        serialized = json.dumps(self.study)
        for person in raw['initial_users.json']:
            self.assertNotIn(str(person['id']), serialized)


if __name__ == '__main__':
    unittest.main(verbosity=2)
