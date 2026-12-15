from fastapi import FastAPI
app=FastAPI(title="Golden Bridge")

@app.get("/")
async def root():
    return{"message":"GoldenBridge is here for your help"}

@app.get("/health")
async def health():
    return{"status":"ok"}
