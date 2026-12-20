from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.security import require_service_token
from app.turns.schemas import TurnRequest, TurnResult
from app.turns.service import TurnService

router = APIRouter(prefix="/v1", dependencies=[Depends(require_service_token)])


def get_turn_service(request: Request) -> TurnService:
    service = request.app.state.turn_service
    assert isinstance(service, TurnService)  # noqa: S101 (set in create_app)
    return service


@router.post("/turns")
async def create_turn(
    body: TurnRequest, service: Annotated[TurnService, Depends(get_turn_service)]
) -> TurnResult:
    return await service.run(body)
