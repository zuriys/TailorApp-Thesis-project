const IS_PRODUCTION = false;

const LOCAL_IP = "192.168.0.102";

const PROD_URL = "https://tailormate-ai.up.railway.app";

export const BACKEND_URL = IS_PRODUCTION ? PROD_URL : `http://${LOCAL_IP}:8000`;
