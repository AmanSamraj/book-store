import { supabaseAdmin } from '../config/supabase.js';
import { fail, ok } from '../utils/responses.js';

export async function getOwnerDashboard(req, res, next) {
  if (req.user.role !== 'owner') return fail(res, 'Access denied: owner access is required.', 403);
  if (!supabaseAdmin) return fail(res, 'Database service is not configured.', 503);
  try {
    const { data, error } = await supabaseAdmin.rpc('get_owner_dashboard_stats');
    if (error) return next(error);
    return ok(res, data, 'Owner dashboard statistics retrieved successfully.');
  } catch (error) { return next(error); }
}
