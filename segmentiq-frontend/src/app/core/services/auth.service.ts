import { Injectable, signal, computed } from '@angular/core';
import { AuthUser } from '../../features/login/login.component';

/**
 * AuthService — Sécurisé
 * ─────────────────────────────────────────────────────────────────────────────
 * Le JWT est stocké dans un cookie HttpOnly positionné par le backend.
 * Il n'est JAMAIS accessible depuis JavaScript (protection XSS).
 *
 * Les infos non-sensibles (email, role, name) sont gardées en mémoire
 * uniquement via un Signal Angular — elles ne persistent pas dans localStorage.
 *
 * Pour que cette approche fonctionne, le backend doit retourner le cookie
 * via Set-Cookie: siq_jwt=<token>; HttpOnly; Secure; SameSite=Strict; Path=/api
 * et toutes les requêtes authentifiées doivent inclure `credentials: 'include'`.
 */

@Injectable({ providedIn: 'root' })
export class AuthService {

  // Infos de session en mémoire seulement (réinitialisées à chaque refresh)
  private readonly _user  = signal<AuthUser | null>(null);

  readonly user    = this._user.asReadonly();
  readonly role    = computed(() => this._user()?.role ?? null);
  readonly isAdmin = computed(() => this._user()?.role === 'admin');

  // ── Login via backend — le cookie HttpOnly est posé par le serveur ─────────
  async loginWithApi(email: string, password: string): Promise<AuthUser> {
    const res = await fetch('/api/auth/login', {
      method:      'POST',
      headers:     { 'Content-Type': 'application/json' },
      credentials: 'include',   // Indispensable pour recevoir et renvoyer le cookie
      body:        JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail ?? 'Email ou mot de passe incorrect');
    }
    const data = await res.json();
    // Le token reste dans le cookie HttpOnly — on ne le lit jamais côté JS.
    // On garde uniquement les métadonnées non-sensibles en mémoire.
    const user: AuthUser = { email, role: data.role, name: data.name };
    this._user.set(user);
    return user;
  }

  // ── Vérifie la session auprès du backend (utile après un refresh de page) ──
  async restoreSession(): Promise<void> {
    try {
      const res = await fetch('/api/auth/me', {
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        this._user.set({ email: data.email, role: data.role, name: data.name });
      } else {
        this._user.set(null);
      }
    } catch {
      this._user.set(null);
    }
  }

  // ── Logout : invalide le cookie côté serveur ───────────────────────────────
  async logout(): Promise<void> {
    await fetch('/api/auth/logout', {
      method:      'POST',
      credentials: 'include',
    }).catch(() => {});
    this._user.set(null);
  }

  // ── Helper : options fetch avec cookies pour les requêtes authentifiées ────
  authFetchOptions(extra: RequestInit = {}): RequestInit {
    return {
      ...extra,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(extra.headers ?? {}),
      },
    };
  }

  // ── Méthode maintenue pour compatibilité avec les autres services ──────────
  // Retourne les headers sans Authorization Bearer (le cookie fait le travail).
  authHeaders(): Record<string, string> {
    return { 'Content-Type': 'application/json' };
  }

  isSessionValid(): boolean {
    return this._user() !== null;
  }
}