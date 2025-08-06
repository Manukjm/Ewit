from fastapi import FastAPI, APIRouter, WebSocket, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime
import asyncio
from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Models
class GestureEvent(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    gesture_type: str
    confidence: float
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    coordinates: Optional[dict] = None

class VoiceCommand(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    command: str
    response: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    session_id: str

class VoiceRequest(BaseModel):
    command: str
    session_id: str

class VirtualAction(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    action_type: str
    source: str  # "gesture" or "voice"
    parameters: Optional[dict] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)

# Initialize Gemini Chat
def get_gemini_chat(session_id: str):
    return LlmChat(
        api_key=os.environ.get('GEMINI_API_KEY'),
        session_id=session_id,
        system_message="""You are an AI assistant for a virtual computer control system. 
        You can help users control their virtual interface through voice commands. 
        You understand commands like:
        - "Open calculator" - opens virtual calculator
        - "Play music" - starts virtual media player  
        - "Show desktop" - shows virtual desktop
        - "Take screenshot" - captures virtual screen
        - "Close application" - closes current virtual app
        - "Navigate to..." - moves cursor or navigates interface
        - "Click here/there" - performs virtual clicks
        
        Respond naturally and confirm actions. Keep responses concise and helpful."""
    ).with_model("gemini", "gemini-2.0-flash")

# API Routes
@api_router.get("/")
async def root():
    return {"message": "Virtual Computer Control API"}

@api_router.post("/gesture")
async def log_gesture(gesture: GestureEvent):
    """Log detected gesture events"""
    await db.gestures.insert_one(gesture.dict())
    return {"status": "logged", "gesture": gesture.gesture_type}

@api_router.get("/gestures")
async def get_recent_gestures():
    """Get recent gesture events"""
    gestures = await db.gestures.find().sort("timestamp", -1).limit(20).to_list(20)
    return [GestureEvent(**g) for g in gestures]

@api_router.post("/voice")
async def process_voice_command(request: VoiceRequest):
    """Process voice command through Gemini AI"""
    try:
        chat = get_gemini_chat(request.session_id)
        user_message = UserMessage(text=request.command)
        response = await chat.send_message(user_message)
        
        # Log the voice interaction
        voice_cmd = VoiceCommand(
            command=request.command,
            response=response,
            session_id=request.session_id
        )
        await db.voice_commands.insert_one(voice_cmd.dict())
        
        return {
            "response": response,
            "session_id": request.session_id,
            "timestamp": voice_cmd.timestamp
        }
    except Exception as e:
        logging.error(f"Voice processing error: {str(e)}")
        return {"error": "Failed to process voice command", "details": str(e)}

@api_router.post("/virtual-action")
async def execute_virtual_action(action: VirtualAction):
    """Execute virtual computer actions"""
    await db.virtual_actions.insert_one(action.dict())
    
    # Process different action types
    response = {"status": "executed", "action": action.action_type}
    
    if action.action_type == "click":
        response["result"] = "Virtual click performed"
    elif action.action_type == "open_app":
        response["result"] = f"Opened {action.parameters.get('app_name', 'application')}"
    elif action.action_type == "navigate":
        response["result"] = "Navigation executed"
    elif action.action_type == "scroll":
        response["result"] = f"Scrolled {action.parameters.get('direction', 'down')}"
    
    return response

@api_router.get("/virtual-actions")
async def get_recent_actions():
    """Get recent virtual actions"""
    actions = await db.virtual_actions.find().sort("timestamp", -1).limit(20).to_list(20)
    return [VirtualAction(**a) for a in actions]

@api_router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """WebSocket for real-time gesture and voice coordination"""
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_json()
            
            if data["type"] == "gesture":
                # Process real-time gesture
                gesture = GestureEvent(
                    gesture_type=data["gesture_type"],
                    confidence=data.get("confidence", 0.0),
                    coordinates=data.get("coordinates")
                )
                await db.gestures.insert_one(gesture.dict())
                await websocket.send_json({
                    "type": "gesture_logged",
                    "gesture": gesture.gesture_type,
                    "id": gesture.id
                })
            
            elif data["type"] == "voice_result":
                # Real-time voice processing result
                await websocket.send_json({
                    "type": "voice_processed",
                    "result": data["result"]
                })
                
    except Exception as e:
        logging.error(f"WebSocket error: {str(e)}")
    finally:
        await websocket.close()

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()