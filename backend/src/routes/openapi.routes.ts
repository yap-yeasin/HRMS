import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';

const router = Router();
const specPath = path.join(__dirname, '../../docs/openapi.yaml');

router.get('/openapi.json', (_req, res) => {
  const doc = yaml.load(fs.readFileSync(specPath, 'utf-8'));
  res.json(doc);
});

router.get('/openapi.yaml', (_req, res) => {
  res.setHeader('Content-Type', 'text/yaml');
  res.send(fs.readFileSync(specPath, 'utf-8'));
});

export default router;
