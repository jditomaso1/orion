/* Reference model catalog snapshot, 2026-12-25. Not account entitlements or direct provider pricing. */
window.ORION_PREVIEW_MODELS = [
  {
    "id": "orion",
    "name": "Orion Intelligence",
    "phase": 0,
    "models": [
      {
        "id": "auto",
        "name": "Intelligent Model Selection",
        "tags": [],
        "hasRate": false,
        "source": "Planned Orion orchestration"
      },
      {
        "id": "dual",
        "name": "Dual-Model Validation",
        "tags": [],
        "hasRate": false,
        "source": "Planned Orion orchestration"
      },
      {
        "id": "multi",
        "name": "Multi-Model Orchestration",
        "tags": [],
        "hasRate": false,
        "source": "Planned Orion orchestration"
      }
    ]
  },
  {
    "id": "openai",
    "name": "OpenAI",
    "phase": 1,
    "models": [
      {
        "id": "openai/gpt-6.3-astra",
        "name": "GPT-6.3 Astra",
        "input": 8,
        "output": 40,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 1050000,
        "maxOutput": 128000,
        "tags": [
          "explicit-caching",
          "file-input",
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "web-search",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "openai/gpt-6.2-astra",
        "name": "GPT-6.2 Astra",
        "input": 8,
        "output": 40,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 1050000,
        "maxOutput": 128000,
        "tags": [
          "explicit-caching",
          "file-input",
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "web-search",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "openai/gpt-6.2-sol",
        "name": "GPT-6.2 Sol",
        "input": 2,
        "output": 10,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 1050000,
        "maxOutput": 128000,
        "tags": [
          "explicit-caching",
          "file-input",
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "web-search",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "openai/gpt-6.1-sol",
        "name": "GPT-6.1 Sol",
        "input": 2,
        "output": 10,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 1050000,
        "maxOutput": 128000,
        "tags": [
          "explicit-caching",
          "file-input",
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "web-search",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "openai/gpt-6.1-terra",
        "name": "GPT-6.1 Terra",
        "input": 1,
        "output": 5,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 1050000,
        "maxOutput": 128000,
        "tags": [
          "explicit-caching",
          "file-input",
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "web-search",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "openai/gpt-6-luna",
        "name": "GPT-6 Luna",
        "input": 0.09999999999999999,
        "output": 0.5,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 1050000,
        "maxOutput": 128000,
        "tags": [
          "explicit-caching",
          "file-input",
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "web-search",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "openai/gpt-5.6-sol",
        "name": "GPT 5.6 Sol",
        "input": 5,
        "output": 30,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 1050000,
        "maxOutput": 128000,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "file-input",
          "vision",
          "web-search",
          "explicit-caching",
          "structured-output",
          "websocket-realtime",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "openai/gpt-5.5",
        "name": "GPT 5.5",
        "input": 5,
        "output": 30,
        "hasRate": true,
        "tiered": true,
        "variable": true,
        "context": 1000000,
        "maxOutput": 128000,
        "tags": [
          "file-input",
          "implicit-caching",
          "reasoning",
          "tool-use",
          "vision",
          "web-search",
          "structured-output",
          "websocket-realtime",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "openai/gpt-4.1-mini",
        "name": "GPT-4.1 Mini",
        "input": 0.4,
        "output": 1.6,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1047576,
        "maxOutput": 32768,
        "tags": [
          "file-input",
          "implicit-caching",
          "tool-use",
          "vision",
          "web-search",
          "structured-output",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "openai/gpt-4.1",
        "name": "GPT-4.1",
        "input": 2,
        "output": 8,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1047576,
        "maxOutput": 32768,
        "tags": [
          "file-input",
          "implicit-caching",
          "tool-use",
          "vision",
          "web-search",
          "structured-output",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "openai/gpt-4.1-nano",
        "name": "GPT-4.1 Nano",
        "input": 0.1,
        "output": 0.4,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1047576,
        "maxOutput": 32768,
        "tags": [
          "file-input",
          "implicit-caching",
          "tool-use",
          "vision",
          "web-search",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "openai/gpt-4o",
        "name": "GPT-4o",
        "input": 2.5,
        "output": 10,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 128000,
        "maxOutput": 16384,
        "tags": [
          "file-input",
          "implicit-caching",
          "tool-use",
          "vision",
          "web-search",
          "structured-output",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "openai/gpt-4o-mini",
        "name": "GPT-4o Mini",
        "input": 0.15,
        "output": 0.6,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 128000,
        "maxOutput": 16384,
        "tags": [
          "file-input",
          "implicit-caching",
          "tool-use",
          "vision",
          "web-search",
          "structured-output",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  },
  {
    "id": "anthropic",
    "name": "Anthropic",
    "phase": 1,
    "models": [
      {
        "id": "anthropic/claude-fable-5.2",
        "name": "Fable 5.2",
        "input": 8,
        "output": 40,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 128000,
        "tags": [
          "explicit-caching",
          "fast",
          "file-input",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "web-search"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "anthropic/claude-fable-5.1",
        "name": "Fable 5.1",
        "input": 10,
        "output": 50,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 128000,
        "tags": [
          "reasoning",
          "tool-use",
          "explicit-caching",
          "file-input",
          "vision",
          "structured-output",
          "web-search"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "anthropic/claude-opus-5.6",
        "name": "Opus 5.6",
        "input": 4,
        "output": 20,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 128000,
        "tags": [
          "explicit-caching",
          "file-input",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "web-search"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "anthropic/claude-opus-5.5",
        "name": "Opus 5.5",
        "input": 4,
        "output": 20,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 128000,
        "tags": [
          "explicit-caching",
          "fast",
          "file-input",
          "reasoning",
          "tool-use",
          "vision",
          "web-search",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "anthropic/claude-sonnet-5.6",
        "name": "Sonnet 5.6",
        "input": 2,
        "output": 10,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 128000,
        "tags": [
          "explicit-caching",
          "file-input",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "web-search"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "anthropic/claude-sonnet-5.5",
        "name": "Sonnet 5.5",
        "input": 2,
        "output": 10,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 128000,
        "tags": [
          "explicit-caching",
          "file-input",
          "reasoning",
          "tool-use",
          "vision",
          "web-search",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "anthropic/claude-haiku-5.5",
        "name": "Haiku 5.5",
        "input": 0.09999999999999999,
        "output": 0.5,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 1000000,
        "maxOutput": 128000,
        "tags": [
          "explicit-caching",
          "file-input",
          "reasoning",
          "tool-use",
          "vision",
          "web-search",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  },
  {
    "id": "google",
    "name": "Google",
    "phase": 1,
    "models": [
      {
        "id": "google/gemini-4-neon",
        "name": "Gemini 4 Neon",
        "input": 3,
        "output": 15,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 1000000,
        "tags": [
          "reasoning",
          "file-input",
          "vision",
          "tool-use",
          "web-search",
          "implicit-caching",
          "video-input",
          "structured-output",
          "fast"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "google/gemini-4-carbon",
        "name": "Gemini 4 Carbon",
        "input": 4,
        "output": 20,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 1000000,
        "tags": [
          "reasoning",
          "file-input",
          "vision",
          "tool-use",
          "web-search",
          "implicit-caching",
          "video-input",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "google/gemini-4-hydrogen",
        "name": "Gemini 4 Hydrogen",
        "input": 1.5,
        "output": 7.5,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 1000000,
        "tags": [
          "reasoning",
          "file-input",
          "vision",
          "tool-use",
          "web-search",
          "implicit-caching",
          "video-input",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "google/gemini-4-argon",
        "name": "Gemini 4 Argon",
        "input": 4,
        "output": 20,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 1000000,
        "tags": [
          "reasoning",
          "file-input",
          "vision",
          "tool-use",
          "web-search",
          "implicit-caching",
          "video-input",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "google/gemini-3.8-flash",
        "name": "Gemini 3.8 Flash",
        "input": 0.75,
        "output": 3.75,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 65535,
        "tags": [
          "reasoning",
          "file-input",
          "vision",
          "tool-use",
          "web-search",
          "implicit-caching",
          "video-input",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "google/gemini-3.5-flash-lite",
        "name": "Gemini 3.5 Flash Lite",
        "input": 0.3,
        "output": 2.5,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 65000,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "file-input",
          "vision",
          "web-search",
          "video-input",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  },
  {
    "id": "deepseek",
    "name": "DeepSeek",
    "phase": 2,
    "models": [
      {
        "id": "deepseek/deepseek-v4.1-flash",
        "name": "DeepSeek V4.1 Flash",
        "input": 0.3,
        "output": 1.2,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 1048576,
        "maxOutput": 32768,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "vision",
          "structured-output",
          "open-weights",
          "file-input"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "deepseek/deepseek-v4-pro",
        "name": "DeepSeek V4 Pro",
        "input": 1.32,
        "output": 3.9600000000000004,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 1048600,
        "maxOutput": 1048600,
        "tags": [
          "implicit-caching",
          "reasoning",
          "tool-use",
          "structured-output",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "deepseek/deepseek-v4-flash",
        "name": "DeepSeek V4 Flash",
        "input": 0.13,
        "output": 0.26,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 1000000,
        "maxOutput": 384000,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "open-weights",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "deepseek/deepseek-v3.2",
        "name": "DeepSeek V3.2",
        "input": 0.62,
        "output": 1.85,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 128000,
        "maxOutput": 8000,
        "tags": [
          "tool-use",
          "open-weights",
          "implicit-caching"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "deepseek/deepseek-r1",
        "name": "DeepSeek-R1",
        "input": 1.35,
        "output": 5.4,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 128000,
        "maxOutput": 8192,
        "tags": [
          "reasoning",
          "tool-use",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  },
  {
    "id": "mistral",
    "name": "Mistral AI",
    "phase": 2,
    "models": [
      {
        "id": "mistral/mistral-large-4",
        "name": "Mistral Large 4",
        "input": 0.7,
        "output": 2.0999999999999996,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1048576,
        "maxOutput": 262144,
        "tags": [
          "reasoning",
          "structured-output",
          "tool-use",
          "vision"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "mistral/mistral-medium-3.5",
        "name": "Mistral Medium Latest",
        "input": 1.5,
        "output": 7.5,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 262144,
        "maxOutput": 256000,
        "tags": [
          "reasoning",
          "tool-use",
          "vision",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "mistral/mistral-5-flash",
        "name": "Mistral 5 Flash",
        "input": 0.21,
        "output": 0.6,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1048576,
        "maxOutput": 262144,
        "tags": [
          "file-input",
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "mistral/mistral-5-nano",
        "name": "Mistral 5 Nano",
        "input": 0.105,
        "output": 0.3,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1048576,
        "maxOutput": 262144,
        "tags": [
          "file-input",
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "mistral/mistral-small",
        "name": "Mistral Small",
        "input": 0.15,
        "output": 0.6,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 262144,
        "maxOutput": 4000,
        "tags": [
          "tool-use",
          "vision",
          "structured-output",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "mistral/ministral-14b",
        "name": "Ministral 14B",
        "input": 0.19999999999999998,
        "output": 0.19999999999999998,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 262144,
        "maxOutput": 256000,
        "tags": [
          "file-input",
          "tool-use",
          "vision",
          "structured-output",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  },
  {
    "id": "spacexai",
    "name": "xAI",
    "phase": 2,
    "models": [
      {
        "id": "spacexai/grok-4.7",
        "name": "Grok 4.7",
        "input": 2,
        "output": 6,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 500000,
        "maxOutput": 500000,
        "tags": [
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "web-search"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "spacexai/grok-4.6",
        "name": "Grok 4.6",
        "input": 2,
        "output": 6,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 500000,
        "maxOutput": 500000,
        "tags": [
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "web-search"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "spacexai/grok-4.5",
        "name": "Grok 4.5",
        "input": 2,
        "output": 6,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 500000,
        "maxOutput": 500000,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "file-input",
          "vision",
          "web-search",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "spacexai/grok-4.20-multi-agent",
        "name": "Grok 4.20 Multi-Agent",
        "input": 1.25,
        "output": 2.5,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 2000000,
        "maxOutput": 2000000,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "vision",
          "file-input",
          "web-search",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  },
  {
    "id": "meta",
    "name": "Meta",
    "phase": 2,
    "models": [
      {
        "id": "meta/muse-wonder-1.0",
        "name": "Muse Wonder",
        "input": 4,
        "output": 20,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1048576,
        "maxOutput": 1048576,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "file-input",
          "vision",
          "structured-output",
          "web-search"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "meta/muse-spark-1.3",
        "name": "Muse Spark 1.3",
        "input": 1.25,
        "output": 4.25,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1048576,
        "maxOutput": 1048576,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "file-input",
          "vision",
          "structured-output",
          "web-search"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "meta/muse-ember-1.1",
        "name": "Muse Ember 1.1",
        "input": 0.07,
        "output": 0.35,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1048576,
        "maxOutput": 1048576,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "file-input",
          "vision",
          "structured-output",
          "web-search"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "meta/llama-4-maverick",
        "name": "Llama 4 Maverick 17B Instruct",
        "input": 0.24,
        "output": 0.9700000000000001,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 128000,
        "maxOutput": 8192,
        "tags": [
          "tool-use",
          "vision",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "meta/llama-4-scout",
        "name": "Llama 4 Scout 17B Instruct",
        "input": 0.16999999999999998,
        "output": 0.66,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 128000,
        "maxOutput": 8192,
        "tags": [
          "tool-use",
          "vision",
          "open-weights",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  },
  {
    "id": "alibaba",
    "name": "Alibaba",
    "phase": 2,
    "models": [
      {
        "id": "alibaba/qwen4-max",
        "name": "Qwen 4 Max",
        "input": 1.5,
        "output": 4.5,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 384000,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "vision",
          "structured-output",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "alibaba/qwen4-35b-a3b",
        "name": "Qwen 4 35B A3B",
        "input": 0.06,
        "output": 0.36,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1048576,
        "maxOutput": 262144,
        "tags": [
          "reasoning",
          "tool-use",
          "structured-output",
          "vision",
          "video-input",
          "implicit-caching",
          "explicit-caching",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "alibaba/qwen3.8-flash",
        "name": "Qwen 3.8 Flash",
        "input": 0.15,
        "output": 0.47,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 991000,
        "maxOutput": 128000,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "file-input",
          "vision",
          "explicit-caching",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "alibaba/qwen3.7-plus",
        "name": "Qwen 3.7 Plus",
        "input": 0.39999999999999997,
        "output": 1.5999999999999999,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 1000000,
        "maxOutput": 64000,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "file-input",
          "vision",
          "explicit-caching"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  },
  {
    "id": "cohere",
    "name": "Cohere",
    "phase": 3,
    "models": [
      {
        "id": "cohere/command-a",
        "name": "Command A",
        "input": 2.5,
        "output": 10,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 256000,
        "maxOutput": 8000,
        "tags": [
          "tool-use",
          "structured-output",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "command-r-plus-08-2024",
        "name": "Command R+ (08-2024)",
        "input": 2.5,
        "output": 10,
        "hasRate": true,
        "context": 128000,
        "maxOutput": 4000,
        "tags": [
          "structured-output",
          "tool-use"
        ],
        "source": "Cohere documentation"
      },
      {
        "id": "command-r-08-2024",
        "name": "Command R (08-2024)",
        "input": 0.15,
        "output": 0.6,
        "hasRate": true,
        "context": 128000,
        "maxOutput": 4000,
        "tags": [
          "structured-output",
          "tool-use"
        ],
        "source": "Cohere documentation"
      }
    ]
  },
  {
    "id": "perplexity",
    "name": "Perplexity",
    "phase": 3,
    "models": [
      {
        "id": "perplexity/sonar",
        "name": "Sonar",
        "input": 0.25,
        "output": 2.5,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 127000,
        "maxOutput": 8000,
        "tags": [
          "vision",
          "web-search",
          "structured-output",
          "reasoning"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "name": "Agent API · Fast",
        "id": "agent-fast",
        "hasRate": false,
        "tags": [
          "tool-use"
        ],
        "source": "Perplexity Agent API effort preset; variable underlying model and tools"
      },
      {
        "name": "Agent API · High",
        "id": "agent-high",
        "hasRate": false,
        "tags": [
          "tool-use"
        ],
        "source": "Perplexity Agent API effort preset; variable underlying model and tools"
      },
      {
        "name": "Agent API · Extra high",
        "id": "agent-xhigh",
        "hasRate": false,
        "tags": [
          "tool-use"
        ],
        "source": "Perplexity Agent API effort preset; variable underlying model and tools"
      }
    ]
  },
  {
    "id": "amazon",
    "name": "Amazon",
    "phase": 3,
    "models": [
      {
        "id": "amazon/nova-2-lite",
        "name": "Nova 2 Lite",
        "input": 0.33,
        "output": 2.75,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 1000000,
        "tags": [
          "file-input",
          "reasoning",
          "tool-use",
          "vision",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "amazon/nova-pro",
        "name": "Nova Pro",
        "input": 0.7999999999999999,
        "output": 3.1999999999999997,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 300000,
        "maxOutput": 8192,
        "tags": [
          "file-input",
          "tool-use",
          "vision",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "amazon/nova-lite",
        "name": "Nova Lite",
        "input": 0.06,
        "output": 0.24,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 300000,
        "maxOutput": 8192,
        "tags": [
          "file-input",
          "tool-use",
          "vision",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "amazon/nova-micro",
        "name": "Nova Micro",
        "input": 0.035,
        "output": 0.14,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 128000,
        "maxOutput": 8192,
        "tags": [
          "tool-use",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  },
  {
    "id": "microsoft",
    "name": "Microsoft",
    "phase": 3,
    "models": [
      {
        "name": "Phi-4",
        "id": "phi-4",
        "context": 16384,
        "maxOutput": 16384,
        "tags": [],
        "hasRate": false,
        "source": "Microsoft Foundry documentation; deployment rates vary"
      },
      {
        "name": "Phi-4 Reasoning",
        "id": "phi-4-reasoning",
        "context": 32768,
        "maxOutput": 32768,
        "tags": [
          "reasoning"
        ],
        "hasRate": false,
        "source": "Microsoft Foundry documentation; deployment rates vary"
      },
      {
        "name": "Phi-4 Mini Reasoning",
        "id": "phi-4-mini-reasoning",
        "context": 128000,
        "maxOutput": 128000,
        "tags": [
          "reasoning"
        ],
        "hasRate": false,
        "source": "Microsoft Foundry documentation; deployment rates vary"
      },
      {
        "name": "Phi-4 Multimodal Instruct",
        "id": "phi-4-multimodal-instruct",
        "context": 131072,
        "maxOutput": 4096,
        "tags": [
          "vision"
        ],
        "hasRate": false,
        "source": "Microsoft Foundry documentation; deployment rates vary"
      },
      {
        "name": "Phi-4 Mini Instruct",
        "id": "phi-4-mini-instruct",
        "context": 131072,
        "maxOutput": 4096,
        "tags": [],
        "hasRate": false,
        "source": "Microsoft Foundry documentation; deployment rates vary"
      }
    ]
  },
  {
    "id": "moonshotai",
    "name": "Moonshot AI",
    "phase": 3,
    "models": [
      {
        "id": "moonshotai/kimi-k3.2-flash",
        "name": "Kimi K3.2 Flash",
        "input": 0.3,
        "output": 1.2,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1048576,
        "maxOutput": 1048576,
        "tags": [
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "moonshotai/kimi-k3.1-pro",
        "name": "Kimi K3.1 Pro",
        "input": 2,
        "output": 10,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 1000000,
        "maxOutput": 262144,
        "tags": [
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "moonshotai/kimi-k3",
        "name": "Kimi K3",
        "input": 3,
        "output": 15,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 1000000,
        "maxOutput": 131072,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "file-input",
          "vision",
          "structured-output",
          "open-weights",
          "explicit-caching",
          "video-input"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "moonshotai/kimi-k2.6",
        "name": "Kimi K2.6",
        "input": 0.95,
        "output": 4,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 262144,
        "maxOutput": 262144,
        "tags": [
          "implicit-caching",
          "reasoning",
          "tool-use",
          "vision",
          "open-weights",
          "structured-output"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  },
  {
    "id": "minimax",
    "name": "MiniMax",
    "phase": 3,
    "models": [
      {
        "id": "minimax/minimax-m4",
        "name": "MiniMax M4",
        "input": 0.7999999999999999,
        "output": 3.1,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1048576,
        "maxOutput": 1048576,
        "tags": [
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "video-input",
          "vision",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "minimax/minimax-m3.1-flash",
        "name": "MiniMax-M3.1-Flash",
        "input": 0.15,
        "output": 0.6,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 1000000,
        "maxOutput": 524288,
        "tags": [
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "minimax/minimax-m3",
        "name": "MiniMax M3",
        "input": 0.3,
        "output": 1.2,
        "hasRate": true,
        "tiered": true,
        "variable": false,
        "context": 1000000,
        "maxOutput": 1000000,
        "tags": [
          "reasoning",
          "tool-use",
          "vision",
          "implicit-caching",
          "structured-output",
          "open-weights",
          "file-input"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "minimax/minimax-m2.5",
        "name": "MiniMax M2.5",
        "input": 0.3,
        "output": 1.2,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 8192,
        "tags": [
          "reasoning",
          "tool-use",
          "structured-output",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  },
  {
    "id": "nvidia",
    "name": "NVIDIA",
    "phase": 3,
    "models": [
      {
        "id": "nvidia/nemotron-3.5-super-vl",
        "name": "NVIDIA Nemotron 3.5 Super VL",
        "input": 0.19999999999999998,
        "output": 0.5,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 1048576,
        "maxOutput": 1048576,
        "tags": [
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "open-weights",
          "video-input"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "nvidia/nemotron-3.5-lightning",
        "name": "Nemotron 3.5 Lightning 30B",
        "input": 0.06,
        "output": 0.16,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 262144,
        "maxOutput": 131072,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "structured-output",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "nvidia/nemotron-3-ultra-550b-a55b",
        "name": "Nemotron 3 Ultra",
        "input": 0.6,
        "output": 2.4,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 1000000,
        "maxOutput": 65000,
        "tags": [
          "reasoning",
          "tool-use",
          "structured-output",
          "open-weights",
          "implicit-caching"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "nvidia/nemotron-3-super-120b-a12b",
        "name": "NVIDIA Nemotron 3 Super 120B A12B",
        "input": 0.15,
        "output": 0.65,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 256000,
        "maxOutput": 32000,
        "tags": [
          "reasoning",
          "tool-use",
          "structured-output",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  },
  {
    "id": "zai",
    "name": "Z.ai",
    "phase": 3,
    "models": [
      {
        "id": "zai/glm-5.4",
        "name": "GLM 5.4",
        "input": 1.4,
        "output": 4.4,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 1048576,
        "maxOutput": 262144,
        "tags": [
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision",
          "explicit-caching"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "zai/glm-5.3-flashx-legal",
        "name": "GLM 5.3 FlashX Legal",
        "input": 0.37,
        "output": 1.25,
        "hasRate": true,
        "tiered": false,
        "variable": false,
        "context": 1000000,
        "maxOutput": 131072,
        "tags": [
          "implicit-caching",
          "reasoning",
          "structured-output",
          "tool-use",
          "vision"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "zai/glm-5.3-flash",
        "name": "GLM 5.3 Flash",
        "input": 0.15,
        "output": 0.5,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 1000000,
        "maxOutput": 131000,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "vision",
          "structured-output",
          "open-weights",
          "video-input"
        ],
        "source": "Vercel AI Gateway reference"
      },
      {
        "id": "zai/glm-5.2",
        "name": "GLM 5.2",
        "input": 1.4,
        "output": 4.4,
        "hasRate": true,
        "tiered": false,
        "variable": true,
        "context": 1000000,
        "maxOutput": 128000,
        "tags": [
          "reasoning",
          "tool-use",
          "implicit-caching",
          "structured-output",
          "open-weights"
        ],
        "source": "Vercel AI Gateway reference"
      }
    ]
  }
];
