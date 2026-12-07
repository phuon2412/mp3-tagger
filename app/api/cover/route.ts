import { fetchCover } from "../../../lib/server/cover";
import { ApiFailure, errorResponse } from "../../../lib/server/errors";
import { checkRateLimit } from "../../../lib/server/rate-limit";
import { releaseIdSchema } from "../../../lib/server/validation";

export async function GET(request: Request): Promise<Response> {
  try {
    checkRateLimit(request);
    const params = new URL(request.url).searchParams;
    const values = params.getAll("releaseId");
    if ([...params.keys()].some((key) => key !== "releaseId") || values.length !== 1) {
      throw new ApiFailure("INVALID_REQUEST");
    }
    const id = releaseIdSchema.safeParse(values[0]);
    if (!id.success) throw new ApiFailure("INVALID_REQUEST");
    return await fetchCover(id.data);
  } catch (error) {
    return errorResponse(error);
  }
}
