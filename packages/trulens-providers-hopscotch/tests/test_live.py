# pyright: reportMissingImports=false, reportMissingModuleSource=false
"""One live feedback call against Hopscotch. Needs HOPSCOTCH_API_KEY."""

import os

import pytest

pytestmark = [
    pytest.mark.live,
    pytest.mark.skipif(
        not os.environ.get("HOPSCOTCH_API_KEY"),
        reason="HOPSCOTCH_API_KEY not set",
    ),
]


def test_live_relevance():
    from trulens.providers.hopscotch import Hopscotch

    provider = Hopscotch()
    score = provider.relevance(
        "What is the capital of France?", "Paris is the capital of France."
    )
    assert 0.0 <= score <= 1.0
    assert score >= 0.5
