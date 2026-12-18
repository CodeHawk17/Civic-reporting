from datetime import datetime
from typing import Optional, Literal
from pydantic import BaseModel, Field

IssueCategory = Literal[
    "Pothole",
    "Streetlight",
    "Garbage",
    "Water Leakage",
    "Drainage",
    "Other",
]

IssueStatus = Literal["Open", "In Progress", "Resolved"]


class IssueCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=120)
    description: str = Field(..., min_length=5, max_length=1000)
    category: IssueCategory
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    address: Optional[str] = Field(default="", max_length=250)
    reporter_name: Optional[str] = Field(default="Anonymous", max_length=80)


class IssueStatusUpdate(BaseModel):
    status: IssueStatus
    resolution_note: Optional[str] = Field(default="", max_length=500)


class IssueResponse(BaseModel):
    id: str
    title: str
    description: str
    category: IssueCategory
    status: IssueStatus
    latitude: float
    longitude: float
    address: str
    reporter_name: str
    upvotes: int
    resolution_note: str
    created_at: datetime
    updated_at: datetime
