from datetime import datetime, timezone
from typing import List, Optional
from bson import ObjectId
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from database import issues_collection
from models import IssueCreate, IssueResponse, IssueStatusUpdate

app = FastAPI(
    title="Civic Problem Reporting & Resolution API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def serialize_issue(doc: dict) -> IssueResponse:
    return IssueResponse(
        id=str(doc["_id"]),
        title=doc["title"],
        description=doc["description"],
        category=doc["category"],
        status=doc["status"],
        latitude=doc["latitude"],
        longitude=doc["longitude"],
        address=doc.get("address", ""),
        reporter_name=doc.get("reporter_name", "Anonymous"),
        upvotes=doc.get("upvotes", 0),
        resolution_note=doc.get("resolution_note", ""),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


def parse_object_id(issue_id: str) -> ObjectId:
    if not ObjectId.is_valid(issue_id):
        raise HTTPException(status_code=400, detail="Invalid issue ID format")
    return ObjectId(issue_id)


@app.get("/api/health")
async def health_check():
    return {"status": "ok"}


@app.post("/api/issues", response_model=IssueResponse, status_code=201)
async def create_issue(payload: IssueCreate):
    now = datetime.now(timezone.utc)
    doc = {
        "title": payload.title.strip(),
        "description": payload.description.strip(),
        "category": payload.category,
        "status": "Open",
        "latitude": payload.latitude,
        "longitude": payload.longitude,
        "address": (payload.address or "").strip(),
        "reporter_name": (payload.reporter_name or "Anonymous").strip() or "Anonymous",
        "upvotes": 0,
        "resolution_note": "",
        "created_at": now,
        "updated_at": now,
    }
    result = await issues_collection.insert_one(doc)
    created_doc = await issues_collection.find_one({"_id": result.inserted_id})
    return serialize_issue(created_doc)


@app.get("/api/issues", response_model=List[IssueResponse])
async def list_issues(
    status: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
):
    query = {}
    if status:
        query["status"] = status
    if category:
        query["category"] = category

    cursor = issues_collection.find(query).sort("created_at", -1)
    issues = []
    async for doc in cursor:
        issues.append(serialize_issue(doc))
    return issues


@app.get("/api/issues/{issue_id}", response_model=IssueResponse)
async def get_issue(issue_id: str):
    oid = parse_object_id(issue_id)
    doc = await issues_collection.find_one({"_id": oid})
    if not doc:
        raise HTTPException(status_code=404, detail="Issue not found")
    return serialize_issue(doc)


@app.post("/api/issues/{issue_id}/upvote", response_model=IssueResponse)
async def upvote_issue(issue_id: str):
    oid = parse_object_id(issue_id)
    now = datetime.now(timezone.utc)
    result = await issues_collection.update_one(
        {"_id": oid},
        {"$inc": {"upvotes": 1}, "$set": {"updated_at": now}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Issue not found")
    updated_doc = await issues_collection.find_one({"_id": oid})
    return serialize_issue(updated_doc)


@app.patch("/api/issues/{issue_id}/status", response_model=IssueResponse)
async def update_issue_status(issue_id: str, payload: IssueStatusUpdate):
    oid = parse_object_id(issue_id)
    now = datetime.now(timezone.utc)
    result = await issues_collection.update_one(
        {"_id": oid},
        {
            "$set": {
                "status": payload.status,
                "resolution_note": (payload.resolution_note or "").strip(),
                "updated_at": now,
            }
        },
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Issue not found")
    updated_doc = await issues_collection.find_one({"_id": oid})
    return serialize_issue(updated_doc)


@app.delete("/api/issues/{issue_id}")
async def delete_issue(issue_id: str):
    oid = parse_object_id(issue_id)
    result = await issues_collection.delete_one({"_id": oid})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Issue not found")
    return {"message": "Issue deleted successfully", "id": issue_id}


@app.get("/api/analytics")
async def get_analytics():
    total = await issues_collection.count_documents({})

    status_counts = {"Open": 0, "In Progress": 0, "Resolved": 0}
    status_pipeline = [{"$group": {"_id": "$status", "count": {"$sum": 1}}}]
    async for row in issues_collection.aggregate(status_pipeline):
        if row["_id"] in status_counts:
            status_counts[row["_id"]] = row["count"]

    category_counts = {
        "Pothole": 0,
        "Streetlight": 0,
        "Garbage": 0,
        "Water Leakage": 0,
        "Drainage": 0,
        "Other": 0,
    }
    category_pipeline = [{"$group": {"_id": "$category", "count": {"$sum": 1}}}]
    async for row in issues_collection.aggregate(category_pipeline):
        if row["_id"] in category_counts:
            category_counts[row["_id"]] = row["count"]

    return {
        "total": total,
        "by_status": status_counts,
        "by_category": category_counts,
    }
