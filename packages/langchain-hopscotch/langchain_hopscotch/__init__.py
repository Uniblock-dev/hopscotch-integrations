"""LangChain integration with Hopscotch."""

from langchain_hopscotch._version import __version__
from langchain_hopscotch.chat_models import ChatHopscotch
from langchain_hopscotch.embeddings import HopscotchEmbeddings

__all__ = [
    "ChatHopscotch",
    "HopscotchEmbeddings",
    "__version__",
]
