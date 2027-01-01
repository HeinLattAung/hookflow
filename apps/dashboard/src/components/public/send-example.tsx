'use client';

import { useState } from 'react';
import { Segments } from '@/components/segments';
import { Code, CopyButton } from '@/components/ui';
import { API_URL } from '@/lib/api';

const CURL = `curl ${API_URL}/v1/events \\
  -H "Authorization: Bearer $HOOKFLOW_API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: ord_123-created" \\
  -d '{
    "eventType": "order.created",
    "data": { "orderId": "ord_123", "total": 49.9 }
  }'`;

const NODE = `import { HookFlow } from '@hookflow/sdk';

const hookflow = new HookFlow({
  apiKey: process.env.HOOKFLOW_API_KEY,
});

await hookflow.sendEvent({
  eventType: 'order.created',
  data: { orderId: 'ord_123', total: 49.9 },
  idempotencyKey: 'ord_123-created',
});`;

/** The same event, sent in two ways. */
export function SendExample() {
  const [language, setLanguage] = useState('curl');
  const code = language === 'curl' ? CURL : NODE;
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">You send this</h3>
        <Segments
          label="Language"
          value={language}
          onChange={setLanguage}
          options={[
            ['curl', 'curl'],
            ['node', 'Node.js'],
          ]}
        />
      </div>
      <Code>{code}</Code>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <CopyButton key={language} text={code} />
        {language === 'node' && (
          <p className="text-small text-soft">
            The SDK is part of the repository. It is not on npm.
          </p>
        )}
      </div>
    </div>
  );
}
