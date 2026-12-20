import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const DOMAINE = "ayabriq.app";
const ROLES = ["admin","bureau","patron","pompiste","magasinier","chef_production","chef_equipe"];
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const rep = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const identifiant = (email: string | undefined) =>
  !email ? "" : email.endsWith("@" + DOMAINE) ? email.slice(0, -DOMAINE.length - 1) : email;
const versEmail = (id: string) => {
  const s = String(id || "").trim().toLowerCase();
  return s.includes("@") ? s : s + "@" + DOMAINE;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u?.user) return rep({ erreur: "Non connecté" }, 401);
    const { data: moi } = await admin.from("profils").select("role, actif").eq("id", u.user.id).single();
    if (!moi || moi.role !== "admin" || !moi.actif) return rep({ erreur: "Réservé à l'administrateur" }, 403);

    const b = await req.json().catch(() => ({}));
    const action = b.action;

    if (action === "liste") {
      const { data: lst, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
      if (error) throw error;
      const { data: profs } = await admin.from("profils").select("*");
      const out = (profs || []).map((p: any) => {
        const au = lst.users.find((x: any) => x.id === p.id);
        return { ...p, identifiant: identifiant(au?.email), derniere_connexion: au?.last_sign_in_at || null };
      });
      return rep({ comptes: out });
    }

    if (action === "creer") {
      const nom = String(b.nom || "").trim();
      const ident = String(b.identifiant || "").trim().toLowerCase();
      const mdp = String(b.mot_de_passe || "");
      if (!nom || !ident) return rep({ erreur: "Nom et identifiant obligatoires" }, 400);
      if (!/^[a-z0-9._@-]{3,60}$/.test(ident)) return rep({ erreur: "Identifiant : lettres, chiffres, point ou tiret, sans espace" }, 400);
      if (mdp.length < 8) return rep({ erreur: "Mot de passe : au moins 8 caractères" }, 400);
      if (!ROLES.includes(b.role)) return rep({ erreur: "Rôle inconnu" }, 400);
      const { data: c, error } = await admin.auth.admin.createUser({ email: versEmail(ident), password: mdp, email_confirm: true });
      if (error) return rep({ erreur: error.message.includes("already") ? "Cet identifiant existe déjà" : error.message }, 400);
      const { error: pe } = await admin.from("profils").insert({ id: c.user.id, nom, role: b.role, equipe_id: b.equipe_id || null });
      if (pe) { await admin.auth.admin.deleteUser(c.user.id); throw pe; }
      return rep({ ok: true, id: c.user.id });
    }

    if (action === "modifier") {
      if (!b.id) return rep({ erreur: "Compte manquant" }, 400);
      const patch: Record<string, unknown> = {};
      if (b.nom !== undefined) patch.nom = String(b.nom).trim();
      if (b.role !== undefined) { if (!ROLES.includes(b.role)) return rep({ erreur: "Rôle inconnu" }, 400); patch.role = b.role; }
      if (b.equipe_id !== undefined) patch.equipe_id = b.equipe_id || null;
      if (b.actif !== undefined) patch.actif = !!b.actif;
      if (b.id === u.user.id && (patch.role && patch.role !== "admin" || patch.actif === false))
        return rep({ erreur: "Tu ne peux pas retirer ton propre accès administrateur" }, 400);
      const { error } = await admin.from("profils").update(patch).eq("id", b.id);
      if (error) throw error;
      if (patch.actif === false) await admin.auth.admin.updateUserById(b.id, { ban_duration: "876000h" });
      if (patch.actif === true) await admin.auth.admin.updateUserById(b.id, { ban_duration: "none" });
      return rep({ ok: true });
    }

    if (action === "mot_de_passe") {
      const mdp = String(b.mot_de_passe || "");
      if (!b.id || mdp.length < 8) return rep({ erreur: "Mot de passe : au moins 8 caractères" }, 400);
      const { error } = await admin.auth.admin.updateUserById(b.id, { password: mdp });
      if (error) throw error;
      return rep({ ok: true });
    }

    return rep({ erreur: "Action inconnue" }, 400);
  } catch (e) {
    return rep({ erreur: String((e as any)?.message || e) }, 500);
  }
});

