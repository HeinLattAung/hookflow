import Link from 'next/link';
import { shortUrl } from '@/lib/format';
import { useLastAnswer } from '@/lib/use-last-answer';
import { Time } from './ui';
import { WithUrl } from './url';

/** Which server it is and what it answered last, in the exact words. */
export function Reason({ id, url }: { id: string; url: string }) {
  const answer = useLastAnswer(id);
  return (
    // Room for the answer, so that nothing moves when it arrives.
    <p className="mt-4 min-h-[2lh] max-w-prose text-lead sm:min-h-[1lh]">
      <span className="font-semibold [overflow-wrap:anywhere]">
        <WithUrl text={shortUrl(url)} />
      </span>
      {answer && (
        <span className="appears">
          {': '}
          <Link href={answer.href} className="tap text-bad underline">
            {answer.text}
          </Link>
          , <Time value={answer.time} />
        </span>
      )}
    </p>
  );
}
