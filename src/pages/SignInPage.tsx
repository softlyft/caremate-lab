// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0
import { Title } from '@mantine/core';
import { SignInForm } from '@medplum/react';
import type { JSX } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { CareMateLogo } from '../caremate/brand/CareMateLogo';

export function SignInPage(): JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  return (
    <SignInForm
      clientId={import.meta.env.MEDPLUM_CLIENT_ID}
      onSuccess={() => navigate('/')?.catch(console.error)}
      onRegister={
        import.meta.env.MEDPLUM_REGISTER_ENABLED === 'true'
          ? () => navigate('/register')?.catch(console.error)
          : undefined
      }
      projectId={searchParams.get('project') || undefined}
      login={searchParams.get('login') || undefined}
    >
      <CareMateLogo height={92} />
      <Title order={3} py="lg">
        Sign in to CareMate Laboratory
      </Title>
    </SignInForm>
  );
}
