from collections.abc import Mapping

from dify_plugin import ModelProvider


class HopscotchProvider(ModelProvider):
    def validate_provider_credentials(self, credentials: Mapping) -> None:
        """Hopscotch models are added one by one; credentials are validated per model."""
        return
