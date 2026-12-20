import csv
import tempfile
import unittest
from pathlib import Path

from scripts.generate_costs_csv import blank_row, clean_parent_title, spreadsheet_text, write_csv


class SpreadsheetTextTests(unittest.TestCase):
    def test_formula_prefixes_are_neutralized(self):
        for text in ("=1+1", "  +1", "-1", "@name", "\ttext"):
            self.assertEqual(spreadsheet_text(text), "'" + text)
        self.assertEqual(spreadsheet_text("Garden work"), "Garden work")

    def test_issue_title_is_safe_in_csv(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "costs.csv"
            write_csv(path, [blank_row(Task=clean_parent_title("[SPRINT 3] =1+1"))])
            with path.open(encoding="utf-8-sig", newline="") as handle:
                self.assertEqual(next(csv.DictReader(handle))["Task"], "'=1+1")
