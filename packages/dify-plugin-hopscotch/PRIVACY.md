# Privacy

The Hopscotch plugin for Dify sends the prompts, conversation history, tool
definitions and model parameters you configure in Dify to
`https://api.hopscotchlabs.ai` (or to the API Base URL you set), authenticated
with your Hopscotch API key. Hopscotch forwards each request to the model
provider that serves the model you chose.

The plugin itself stores no user data, does not log API keys, and makes no
network calls to any other domain when the default base URL is used.

See https://hopscotchlabs.ai for the Hopscotch privacy policy and terms.
