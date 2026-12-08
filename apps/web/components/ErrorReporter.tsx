'use client';
import { useEffect } from 'react';
import { installErrorReporter } from '../lib/browser/errorReporter.ts';

export function ErrorReporter() {
  useEffect(() => installErrorReporter(), []);
  return null;
}
