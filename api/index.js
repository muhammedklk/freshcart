import { handleServerlessRequest } from '../backend/src/serverless.js';

export default async function handler(req, res) {
  return handleServerlessRequest(req, res);
}

