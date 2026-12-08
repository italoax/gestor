'use client';
// Último recurso: o próprio layout quebrou, então esta tela traz <html> e <body>.
import { ErrorFallback } from '../components/ErrorFallback.tsx';
export default function GlobalError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-br">
      <body>
        <ErrorFallback {...props} />
      </body>
    </html>
  );
}
