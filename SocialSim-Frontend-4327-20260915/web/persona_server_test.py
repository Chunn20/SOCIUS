"""Integration tests: immutable old revisions, one imported revision, portable reload."""
import json
from pathlib import Path
import tempfile
import unittest
from server import CaseLibrary

ROOT = Path(__file__).parent

class PersonaVersionTests(unittest.TestCase):
    def test_bootstrap_adds_one_revision_and_never_rewrites_old_cases(self):
        with tempfile.TemporaryDirectory(prefix='qingjing-persona-test-') as folder:
            root = Path(folder)
            (root / 'data').mkdir()
            (root / 'bundled-case.json').write_bytes((ROOT / 'bundled-case.json').read_bytes())
            (root / 'data/event-case.json').write_bytes((ROOT / 'data/event-case.json').read_bytes())
            first = CaseLibrary(root)
            old = {p.relative_to(root):p.read_bytes() for p in (root / 'case-library/cases').glob('*/*.json')}
            (root / 'data/persona-case.json').write_bytes((ROOT / 'data/persona-case.json').read_bytes())
            added = CaseLibrary(root)
            listing = added.list_cases()
            self.assertEqual(len(listing['cases']), 2)
            self.assertEqual(sorted(len(c['versions']) for c in listing['cases']), [1,2])
            current = added.get(**{'case_id':listing['active']['caseId'], 'version_id':listing['active']['versionId']})
            self.assertEqual(current['snapshot']['task']['modelId'],'event-persona-replay')
            self.assertEqual(current['versionNumber'],2)
            self.assertEqual(next(v for c in listing['cases'] for v in c['versions'] if v['versionId']==current['versionId'])['status'],'recorded_partial')
            for p, data in old.items(): self.assertEqual((root / p).read_bytes(), data)
            # Restart must retain an explicit choice of the old observation version.
            added.activate({'caseId':current['caseId'],'versionId':current['baseVersionId']})
            restarted = CaseLibrary(root)
            self.assertEqual(restarted.list_cases()['active']['versionId'],current['baseVersionId'])
            self.assertEqual(sum(len(c['versions']) for c in restarted.list_cases()['cases']),3)
            for p, data in old.items(): self.assertEqual((root / p).read_bytes(), data)
            with tempfile.TemporaryDirectory(prefix='qingjing-portable-test-') as other:
                imported = CaseLibrary(Path(other),bootstrap=False)
                imported.import_library(restarted.export(current['caseId']))
                self.assertEqual(imported.get(current['caseId'],current['versionId']),current)

if __name__ == '__main__': unittest.main()
