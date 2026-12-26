"""Pydantic schemas for the Shipment AI Glass Box FastAPI serving endpoint."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field, field_validator


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=4000)


class ChatStreamRequest(BaseModel):
    messages: list[ChatMessage] = Field(default_factory=list, max_length=40)
    # Optional exact token prefix for zero-drift reply branching!
    prefix_token_ids: list[int] | None = Field(default=None, max_length=2048)
    temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    top_k: int = Field(default=40, ge=1, le=200)
    max_new_tokens: int = Field(default=96, ge=1, le=256)
    seed: int | None = Field(default=42, ge=0, le=2_147_483_647)

    @field_validator("messages")
    @classmethod
    def check_has_prompt(cls, v: list[ChatMessage]) -> list[ChatMessage]:
        return v


class CandidateToken(BaseModel):
    token_id: int
    text: str
    prob: float = Field(..., ge=0.0, le=1.0)       # post-temperature / post-top_k sampling probability
    raw_prob: float = Field(..., ge=0.0, le=1.0)   # pre-temperature softmax probability (T=1.0)
    logprob: float                                  # natural log of raw_prob (or clamped floor)


class TokenEvent(BaseModel):
    index: int
    token_id: int
    text: str
    prob: float
    raw_prob: float
    logprob: float
    entropy: float        # Shannon entropy of raw distribution in bits
    top5: list[CandidateToken]
    prefix_token_ids: list[int]  # exact token ids up to and INCLUDING this token (for branching!)
