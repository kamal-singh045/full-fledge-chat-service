import { ConversationType } from "../../generated/prisma";

export interface ICreateConversationReqBody {
  type: ConversationType;
  participants: string[];
  title?: string;
  description?: string;
  avatarUrl?: string;
}
