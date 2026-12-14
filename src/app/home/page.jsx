import { redirect } from 'next/navigation';

// /home is another address of the home page.
export default function HomeAliasPage() {
  redirect('/');
}
