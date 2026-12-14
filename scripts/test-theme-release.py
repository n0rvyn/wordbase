import json
from pathlib import Path
import runpy
import tempfile
import unittest

release = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'deploy/theme-release.py'))


class ThemeRelease(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.root = Path(root.name)
        self.live, self.candidate, self.previous = [self.root / name for name in ('live','candidate','previous')]
        for folder, name in [(self.live,'classic'),(self.candidate,'julian-cafe'),(self.previous,'older')]:
            folder.mkdir()
            for page in ['index','en','apps','writing','podcast','admin/settings']:
                file = folder / (page+'.html')
                file.parent.mkdir(exist_ok=True)
                file.write_text(f'<html data-site-theme="{name}"><link rel="canonical"><main id="main">')
            for asset in ('rss.xml','sitemap.xml','search.html','search-index.json'):
                (folder / asset).write_text('[]' if asset.endswith('.json') else 'test')
            (folder/'search.html').write_text((folder/'index.html').read_text())

    def test_missing_route(self):
        release['validate'](self.candidate,'julian-cafe',self.live)
        (self.live/'article.html').write_text('post')
        with self.assertRaisesRegex(ValueError,'route missing'):
            release['validate'](self.candidate,'julian-cafe',self.live)

    def test_readback_failure_restores_live_and_retained_release(self):
        def fail(folder, theme, origin):
            self.assertIn(theme,(self.live/'index.html').read_text())
            raise ValueError('simulated failed HTTP readback')
        promote=release['promote']
        from unittest.mock import patch
        with patch.dict(promote.__globals__,verify_live=fail):
            with self.assertRaisesRegex(ValueError,'simulated'):
                promote(self.candidate,self.live,self.previous,'julian-cafe','')
        self.assertIn('classic',(self.live/'index.html').read_text())
        self.assertIn('older',(self.previous/'index.html').read_text())

    def test_unknown_theme_cannot_run_build(self):
        data=self.root/'packages/api/data'
        data.mkdir(parents=True)
        (self.root/'packages/web').mkdir()
        marker=data/'.theme-request'
        marker.write_text(json.dumps(dict(action='activate',theme='../outside')))
        with self.assertRaises(ValueError):
            release['run'](self.root)
        self.assertFalse(marker.exists())
        self.assertIn('failed',(self.root/'packages/web/.theme-state/status.json').read_text())


if __name__=='__main__':
    unittest.main()
