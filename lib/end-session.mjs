export async function endSession(createClient) {
  try {
    const client = await createClient();
    const { error } = await client.auth.signOut();
    return !error;
  } catch { return false; }
}
