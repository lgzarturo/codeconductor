---
id: fastapi-pydantic-strict
name: fastapi-pydantic-strict
description: >
  Apply Pydantic v2 strict validation when the request or existing API contract
  requires rejecting coercion. Use for FastAPI validation and dependency
  lifecycles; preserve the existing package manager and sync/async DB stack.
user-invokable: true
license: MIT
metadata:
  author: lgzarturo
  category: validation
compatibility:
  tools: [claude, codex, gemini, agy, opencode]
  stacks:
    languages: [python]
    frameworks: [fastapi, pydantic]
paths:
  - "**/*.py"
---
# FastAPI Pydantic Strict

## Core Principles

1. **Pydantic v2 Model Configuration**: Use `model_config = ConfigDict(strict=True)` when coercion is outside the accepted contract. Do not change an existing API's coercion behavior without a compatibility decision.
2. **Dependencies**: Use dependency generators for resource cleanup; choose `def` or `async def` to match the DB driver and context manager.
3. **Environment Management**: Preserve the repository's package manager and lockfile; use `uv` when the project already uses it or setup is requested.

## Code Blueprint

```python
from fastapi import FastAPI, Depends
from pydantic import BaseModel, ConfigDict, Field

app = FastAPI()

class StrictUser(BaseModel):
    model_config = ConfigDict(strict=True)
    
    id: int
    name: str = Field(..., min_length=2)
    email: str

@app.post("/users", response_model=StrictUser)
async def create_user(user: StrictUser):
    return user
```
