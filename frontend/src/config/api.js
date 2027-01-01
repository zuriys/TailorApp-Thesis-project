const IS_PRODUCTION = true;

const LOCAL_IP = "192.168.0.102";

const PROD_URL = "https://tailorapp-thesis-project-production.up.railway.app";

export const BACKEND_URL = IS_PRODUCTION ? PROD_URL : `http://${LOCAL_IP}:8000`;
