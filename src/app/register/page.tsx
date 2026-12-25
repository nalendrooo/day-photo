import { Suspense } from 'react';
import AuthForm from '@/components/AuthForm';
import Header from '@/components/Header';

export const metadata = { title: 'Daftar — ddaysbooth' };

export default function RegisterPage() {
  return (
    <>
      <Header />
      <main className="wrap narrow">
        <Suspense><AuthForm mode="register" /></Suspense>
      </main>
    </>
  );
}
