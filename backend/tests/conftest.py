"""Shared test setup. pytest loads this file automatically.

A "fixture" is something a test asks for by naming it as a parameter:
    def test_x(client): ...
pytest then builds a fresh app and test client for that test.
"""

import pytest

from app import create_app


@pytest.fixture
def app():
    return create_app("testing")


@pytest.fixture
def client(app):
    return app.test_client()
