from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.models import User
from app.my_work import my_work

router = APIRouter(prefix="/v1/me", tags=["me"])


@router.get("/work")
def get_my_work(
    days: int = Query(default=30, ge=1, le=365),
    user_id: str = Query(default="", max_length=64),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> dict:
    """What the signed-in person has worked on: notebooks, blueprints, time, cost and the budget they have left.

    Always scoped to the caller. Admins and champions may pass user_id to look at one colleague's work.
    """
    person = user
    if user_id and user_id != user.id:
        if user.role not in ("admin", "champion"):
            raise HTTPException(status_code=403, detail="Only admins and champions can view another person's work")
        person = db.get(User, user_id)
        if person is None:
            raise HTTPException(status_code=404, detail="Unknown person")
    return my_work(db, person, days)


@router.get("/people")
def people(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """The people a leader can switch My Work to. Everyone else gets only themselves."""
    if user.role not in ("admin", "champion"):
        return {"people": [{"id": user.id, "name": user.name, "department": user.department}]}
    return {"people": [{"id": u.id, "name": u.name, "department": u.department} for u in db.scalars(select(User).order_by(User.name))]}
