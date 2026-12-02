"""CSV import (HLD M8, flow F7).

Every row is checked before anything is written. Rows go through the same path
as the admin forms: new -> draft, draft -> updated, published -> change proposals
(source "csv") for Review changes. Rows with errors are skipped and listed.
"""
