from langchain_hopscotch import __all__

EXPECTED_ALL = [
    "ChatHopscotch",
    "HopscotchEmbeddings",
    "__version__",
]


def test_all_imports() -> None:
    assert sorted(EXPECTED_ALL) == sorted(__all__)
