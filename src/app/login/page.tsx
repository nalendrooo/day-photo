import { Suspense } from 'react';
import AuthForm from '@/components/AuthForm';
import Header from '@/components/Header';

export const metadata = { title: 'Masuk — Day Photo' };

export default function LoginPage() {
  return (
    <>
      <Header tag="MASUK" />
      <main className="wrap narrow">
        <Suspense><AuthForm mode="login" /></Suspense>
      </main>
    </>
  );
}
