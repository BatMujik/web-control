"""
FastAPI Backend for STM32 Sensor Dashboard
Provides WebSocket for real-time data and REST endpoints for commands
"""

import asyncio
import json
from contextlib import asynccontextmanager
from typing import Dict, Any, List
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel

from spi_bridge import get_bridge, SpiBridge


class CommandRequest(BaseModel):
    """Command request model"""
    esc: float = None
    servo: float = None
    mux: int = None
    raw: bool = None


class ConnectionManager:
    """Manages WebSocket connections"""
    
    def __init__(self):
        self.active_connections: List[WebSocket] = []
    
    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        print(f"[WS] Client connected. Total: {len(self.active_connections)}")
    
    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
        print(f"[WS] Client disconnected. Total: {len(self.active_connections)}")
    
    async def broadcast(self, message: Dict[str, Any]):
        """Send message to all connected clients"""
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except:
                disconnected.append(connection)
        
        # Clean up disconnected clients
        for conn in disconnected:
            self.disconnect(conn)


manager = ConnectionManager()
bridge: SpiBridge = None
sensor_task: asyncio.Task = None


async def sensor_broadcast_loop():
    """Background task to broadcast sensor data at ~20Hz"""
    global bridge
    
    while True:
        try:
            if manager.active_connections:
                data = await bridge.get_sensor_data_async()
                if data:
                    await manager.broadcast({
                        'type': 'sensor_data',
                        'data': data
                    })
            await asyncio.sleep(0.05)  # 20Hz
        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"[Sensor Loop] Error: {e}")
            await asyncio.sleep(0.1)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan - startup and shutdown"""
    global bridge, sensor_task
    
    # Startup
    print("[Server] Starting STM32 Dashboard Backend...")
    bridge = get_bridge()
    
    # Start sensor broadcast loop
    sensor_task = asyncio.create_task(sensor_broadcast_loop())
    print("[Server] Sensor broadcast loop started")
    
    yield
    
    # Shutdown
    print("[Server] Shutting down...")
    if sensor_task:
        sensor_task.cancel()
        try:
            await sensor_task
        except asyncio.CancelledError:
            pass
    
    if bridge:
        bridge.disconnect()


app = FastAPI(
    title="STM32 Sensor Dashboard",
    description="Real-time sensor monitoring and control for STM32 Black Pill",
    version="1.0.0",
    lifespan=lifespan
)

# Serve static files (frontend)
frontend_path = Path(__file__).parent.parent / "frontend"
if frontend_path.exists():
    app.mount("/static", StaticFiles(directory=str(frontend_path)), name="static")


@app.get("/")
async def root():
    """Serve the main dashboard page"""
    index_path = frontend_path / "index.html"
    if index_path.exists():
        return FileResponse(str(index_path))
    return {"message": "STM32 Dashboard API", "docs": "/docs"}


@app.get("/api/status")
async def get_status():
    """Get current system status"""
    return {
        "status": "ok",
        "bridge": bridge.current_state if bridge else None
    }


@app.post("/api/command")
async def send_command(cmd: CommandRequest):
    """Send command to STM32"""
    if not bridge:
        raise HTTPException(status_code=503, detail="SPI bridge not initialized")
    
    data = await bridge.send_command_async(
        esc=cmd.esc,
        servo=cmd.servo,
        mux=cmd.mux,
        raw=cmd.raw
    )
    
    if data is None:
        raise HTTPException(status_code=500, detail="Failed to communicate with STM32")
    
    return {"status": "ok", "data": data}


@app.get("/api/sensors")
async def get_sensors():
    """Get current sensor data"""
    if not bridge:
        raise HTTPException(status_code=503, detail="SPI bridge not initialized")
    
    data = await bridge.get_sensor_data_async()
    if data is None:
        raise HTTPException(status_code=500, detail="Failed to read sensors")
    
    return data


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """
    WebSocket endpoint for real-time bidirectional communication
    
    Client -> Server messages:
    {
        "type": "command",
        "esc": 0-100,      // optional
        "servo": 0-180,    // optional
        "mux": 0-3,        // optional
        "raw": true/false  // optional
    }
    
    Server -> Client messages:
    {
        "type": "sensor_data",
        "data": { ... sensor values ... }
    }
    """
    await manager.connect(websocket)
    
    # Send initial state
    await websocket.send_json({
        'type': 'connected',
        'state': bridge.current_state if bridge else {}
    })
    
    try:
        while True:
            # Receive and process commands from client
            message = await websocket.receive_text()
            
            try:
                data = json.loads(message)
                
                if data.get('type') == 'command':
                    result = await bridge.send_command_async(
                        esc=data.get('esc'),
                        servo=data.get('servo'),
                        mux=data.get('mux'),
                        raw=data.get('raw')
                    )
                    
                    # Send immediate response
                    if result:
                        await websocket.send_json({
                            'type': 'command_response',
                            'data': result
                        })
                
                elif data.get('type') == 'ping':
                    await websocket.send_json({'type': 'pong'})
                    
            except json.JSONDecodeError:
                await websocket.send_json({
                    'type': 'error',
                    'message': 'Invalid JSON'
                })
                
    except WebSocketDisconnect:
        manager.disconnect(websocket)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )

