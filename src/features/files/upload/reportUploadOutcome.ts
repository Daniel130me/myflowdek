import { toast } from 'sonner';
import type { UploadOutcome } from './uploadTaskFiles';

/** One success toast for the batch and one error toast per failed file. */
export function reportUploadOutcome({ uploaded, failed }: UploadOutcome): void {
  for (const failure of failed) {
    toast.error(`Couldn't upload ${failure.name}`, { description: failure.reason });
  }
  if (uploaded.length > 0) {
    toast.success(uploaded.length === 1 ? `Uploaded ${uploaded[0].name}` : `${uploaded.length} files uploaded`);
  }
}
