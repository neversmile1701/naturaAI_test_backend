// Authentication handlers

import { getSupabaseClient, getSupabaseServiceClient } from './supabase';
import type { Env, AuthRequest } from './types';

export async function handleRegister(request: Request, env: Env): Promise<Response> {
  try {
    const body = await request.json() as AuthRequest;
    const { username, password, email } = body;

    if (!username || !password) {
      return new Response(JSON.stringify({ error: 'Username and password are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const serviceSupabase = getSupabaseServiceClient(env);

    // Create user with Supabase Auth using service role
    // Using email as username@naturaai.local if not provided
    const userEmail = email || `${username}@naturaai.local`;

    const { data: authData, error: authError } = await serviceSupabase.auth.admin.createUser({
      email: userEmail,
      password: password,
      email_confirm: true, // Auto-confirm email for local development
    });

    if (authError) {
      return new Response(JSON.stringify({ error: authError.message }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (!authData.user) {
      return new Response(JSON.stringify({ error: 'Failed to create user' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Create profile using service role client
    const { error: profileError } = await serviceSupabase
      .from('profiles')
      .insert({
        id: authData.user.id,
        username: username,
      });

    if (profileError) {
      // If profile creation fails, delete the user
      await serviceSupabase.auth.admin.deleteUser(authData.user.id);
      return new Response(JSON.stringify({ error: profileError.message }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Sign in the user to get a session
    const { data: signInData, error: signInError } = await serviceSupabase.auth.signInWithPassword({
      email: userEmail,
      password: password,
    });

    if (signInError) {
      return new Response(JSON.stringify({ error: 'User created but login failed' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({
      user: {
        id: authData.user.id,
        username: username,
        email: userEmail,
      },
      session: signInData.session,
    }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Registration error:', error);
    return new Response(JSON.stringify({ error: 'Invalid request body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function handleLogin(request: Request, env: Env): Promise<Response> {
  try {
    const body = await request.json() as AuthRequest;
    const { username, password } = body;

    if (!username || !password) {
      return new Response(JSON.stringify({ error: 'Username and password are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const serviceSupabase = getSupabaseServiceClient(env);

    // Get user email from username
    const { data: profile, error: profileError } = await serviceSupabase
      .from('profiles')
      .select('id')
      .eq('username', username)
      .single();

    if (profileError || !profile) {
      return new Response(JSON.stringify({ error: 'Invalid credentials' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Get user from auth using service client (has admin privileges)
    const { data: userData } = await serviceSupabase.auth.admin.getUserById(profile.id);

    if (!userData.user?.email) {
      return new Response(JSON.stringify({ error: 'Invalid credentials' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Sign in with email and password using regular client
    const supabase = getSupabaseClient(env);
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: userData.user.email,
      password: password,
    });

    if (authError) {
      return new Response(JSON.stringify({ error: 'Invalid credentials' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({
      user: {
        id: authData.user.id,
        username: username,
        email: authData.user.email,
      },
      session: authData.session,
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Login error:', error);
    return new Response(JSON.stringify({ error: 'Invalid request body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function handleGetMe(request: Request, env: Env): Promise<Response> {
  const authHeader = request.headers.get('Authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const token = authHeader.substring(7);
  const supabase = getSupabaseClient(env, token);

  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Get profile
  const { data: profile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .single();

  return new Response(JSON.stringify({
    user: {
      id: user.id,
      username: profile?.username,
      email: user.email,
    },
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

