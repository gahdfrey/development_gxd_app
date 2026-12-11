import { db } from "./db";
import { users, roles, organisations } from "./db/schema";
import { and, eq, isNull, sql } from "drizzle-orm";
import { normalizeEmail } from "@/lib/utils/normalizeEmail";
import { passwordProblem } from "@/lib/passwordPolicy";
import bcrypt from "bcryptjs";

const SUPERADMIN_PERMISSIONS = {
  dashboard: ["add", "edit", "view", "delete", "print"],
  analytics: ["view"],
  patients: ["add", "view", "edit", "delete", "print"],
  appointments: ["add", "view", "edit", "delete", "print"],
  "my-appointments": ["view"],
  "all-appointments": ["add", "view", "edit", "delete", "print"],
  admission: ["add", "view", "edit", "delete", "print"],
  users: ["add", "view", "edit", "delete", "print"],
  "data-requests": ["add", "view", "edit", "delete"],
  roles: ["add", "view", "edit", "delete"],
  setup: ["view", "edit"],
  finance: ["add", "view", "edit", "delete", "print"],
  laboratory: ["add", "view", "edit", "delete", "print"],
  radiography: ["add", "view", "edit", "delete", "print"],
  "my-history": ["view"],
  "supply-orders": ["add", "view", "edit", "delete", "print"],
  products: ["add", "view", "edit", "delete", "print"],
  orders: ["add", "view", "edit", "delete", "print"],
  pharmacy: ["add", "view", "edit", "delete", "print"],
};

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/**
 * Create a new user in the database
 */
export async function createUser(data: {
  firstname: string;
  lastname: string;
  username: string;
  email: string;
  password: string;
  organisationId: number;
  roleId?: number;
}) {
  const hashedPassword = await bcrypt.hash(data.password, 10);

  const [user] = await db
    .insert(users)
    .values({
      firstname: data.firstname,
      lastname: data.lastname,
      username: data.username,
      email: normalizeEmail(data.email),
      password: hashedPassword,
      organisationId: data.organisationId,
      roleId: data.roleId || null,
    })
    .returning();

  return user;
}

/**
 * Self-service signup: creates a brand-new organisation, seeds it with a
 * Superadmin role, and creates the signing-up user as that org's first
 * (and only) Superadmin. Each signup always creates its own organisation,
 * so this can never grant admin rights on an org the user doesn't own.
 */
export async function createOrganisationWithSuperadmin(data: {
  organisationName: string;
  firstname: string;
  lastname: string;
  username: string;
  email: string;
  password: string;
  termsVersion: string;
}) {
  const hashedPassword = await bcrypt.hash(data.password, 10);
  const baseSlug = slugify(data.organisationName) || "organisation";

  return db.transaction(async (tx) => {
    let slug = baseSlug;
    for (let attempt = 0; ; attempt++) {
      const [existing] = await tx
        .select({ id: organisations.id })
        .from(organisations)
        .where(eq(organisations.slug, slug))
        .limit(1);
      if (!existing) break;
      attempt += 1;
      slug = `${baseSlug}-${attempt + 1}`;
    }

    const [organisation] = await tx
      .insert(organisations)
      .values({
        name: data.organisationName,
        slug,
        // Self sign-ups can't register patients until a platform admin
        // verifies the facility (lib/facilityVerification.ts).
        verificationStatus: "unverified",
        termsAcceptedAt: new Date(),
        termsVersion: data.termsVersion,
      })
      .returning();

    const [superadminRole] = await tx
      .insert(roles)
      .values({
        organisationId: organisation.id,
        name: "Superadmin",
        description: "Full system access",
        permissions: SUPERADMIN_PERMISSIONS,
      })
      .returning();

    const [user] = await tx
      .insert(users)
      .values({
        firstname: data.firstname,
        lastname: data.lastname,
        username: data.username,
        email: normalizeEmail(data.email),
        password: hashedPassword,
        organisationId: organisation.id,
        roleId: superadminRole.id,
      })
      .returning();

    return { organisation, user };
  });
}

/**
 * Find user by email with role name
 */
export async function getUserByEmail(email: string) {
  const result = await db
    .select({
      id: users.id,
      username: users.username,
      email: users.email,
      firstname: users.firstname,
      lastname: users.lastname,
      password: users.password,
      roleId: users.roleId,
      patientId: users.patientId,
      organisationId: users.organisationId,
      isPlatformAdmin: users.isPlatformAdmin,
      mfaSecret: users.mfaSecret,
      mfaEnabledAt: users.mfaEnabledAt,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
      roleName: roles.name,
    })
    .from(users)
    .leftJoin(roles, eq(users.roleId, roles.id))
    // lower() also matches any old mixed-case row the cleanup migration had to skip.
    .where(and(sql`lower(${users.email}) = ${normalizeEmail(email)}`, isNull(users.deletedAt)))
    .limit(1);

  if (result.length === 0) return undefined;

  return result[0];
}

/**
 * Find user by username
 */
export async function getUserByUsername(username: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.username, username));
  return user;
}

/**
 * Verify user password
 */
export async function verifyPassword(password: string, hashedPassword: string) {
  return await bcrypt.compare(password, hashedPassword);
}

/**
 * Validate user registration data
 */
export function validateRegistrationData(data: {
  firstname?: string;
  lastname?: string;
  username?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}) {
  const errors: Record<string, string> = {};

  if (!data.firstname || data.firstname.length < 2) {
    errors.firstname = "First name must be at least 2 characters";
  }

  if (!data.lastname || data.lastname.length < 2) {
    errors.lastname = "Last name must be at least 2 characters";
  }

  if (!data.username || data.username.length < 3) {
    errors.username = "Username must be at least 3 characters";
  }

  if (!data.email || !/\S+@\S+\.\S+/.test(data.email)) {
    errors.email = "Valid email is required";
  }

  const passwordError = passwordProblem(data.password);
  if (passwordError) {
    errors.password = passwordError;
  }

  if (data.password !== data.confirmPassword) {
    errors.confirmPassword = "Passwords do not match";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
