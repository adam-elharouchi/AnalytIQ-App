import { useSession } from '@/auth/session';
import { ComingSoon } from '@/components/ComingSoon';

export default function Home() {
  const { user } = useSession();
  const first = user?.name?.split(' ')[0];
  return (
    <ComingSoon
      title="due_today"
      heading={first ? `You're signed in, ${first}.` : "You're signed in."}
      body="Today's review lands here in the next build: the cards that are due, and how long they'll take."
    />
  );
}
