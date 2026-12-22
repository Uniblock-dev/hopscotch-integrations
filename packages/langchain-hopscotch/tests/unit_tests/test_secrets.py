from langchain_hopscotch import ChatHopscotch


def test_chat_hopscotch_secrets() -> None:
    o = ChatHopscotch(model="z-ai/glm-5.3", api_key="foo")  # type: ignore[arg-type]
    s = str(o)
    assert "foo" not in s
