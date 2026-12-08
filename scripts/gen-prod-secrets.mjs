#!/usr/bin/env node
import crypto from 'node:crypto';

const jwtAccess = crypto.randomBytes(48).toString('hex');
const jwtRefresh = crypto.randomBytes(48).toString('hex');
const dataKey = crypto.randomBytes(32).toString('hex');

console.log(`JWT_ACCESS_SECRET=${jwtAccess}`);
console.log(`JWT_REFRESH_SECRET=${jwtRefresh}`);
console.log(`DATA_ENCRYPTION_KEY=${dataKey}`);
