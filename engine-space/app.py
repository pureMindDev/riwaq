# Entry point for a free Hugging Face Space (Gradio SDK): runs the Riwaq engine's FastAPI app on the port Spaces expects.
# UNTESTED on Hugging Face (written from their documented behaviour); see ../docs/HOSTING.md.
import uvicorn

import server

if __name__ == "__main__":
    uvicorn.run(server.app, host="0.0.0.0", port=7860)
