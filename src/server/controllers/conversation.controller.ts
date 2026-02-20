import { RequestHandler } from "express";
import { X_USER_ID } from "../utils/common/constant.common";
import { ICreateConversationReqBody } from "../interfaces";
import { ConversationType, ParticipantRole } from "../../generated/prisma";
import { CustomError } from "../utils/helper";
import HttpStatus from "../utils/helper/http-status.helper";
import { prismaClient } from "../lib";

class ConversationController {
  createConversation: RequestHandler = async (req, res, next) => {
    try {
      const userId = req.headers[X_USER_ID] as string;
      const body = req.body as ICreateConversationReqBody;
      const { type, title, description } = body;
      if (!userId) {
        throw new CustomError(HttpStatus.UNAUTHORIZED, "User not authenticated");
      }
      // GROUP validations
      if (type === ConversationType.GROUP) {
        if (!body.title) {
          throw new CustomError(
            HttpStatus.BAD_REQUEST,
            "Title is required to create a group"
          );
        } else if (body.participants.length < 2) {
          throw new CustomError(
            HttpStatus.BAD_REQUEST,
            "Please add at least 2 participants to create a group"
          );
        }
        if (req.file) {
          // TODO: upload to S3 and set body.avatarUrl
        }
      }
      // DIRECT validations
      let directKey: string | undefined;
      if (type === ConversationType.DIRECT) {
        if (!body.participants || body.participants.length !== 1) {
          throw new CustomError(
            HttpStatus.BAD_REQUEST,
            "Direct conversation must have exactly one participant"
          );
        } else if (body.participants[0] === userId) {
          throw new CustomError(
            HttpStatus.BAD_REQUEST,
            "You cannot create conversation with yourself"
          );
        }
        // Check existing conversation
        const otherUserId = body.participants[0] as string;
        directKey = [userId, otherUserId].sort().join(":");

        const existingConversation = await prismaClient.conversation.findFirst({
          where: {
            type: ConversationType.DIRECT,
            directKey
          }
        });
        if (existingConversation) {
          res.status(200).json({
            status: "success",
            message: "Conversation already exists, Skipping creation",
          });
        }
      }
      // Remove duplicates & ensure creator included
      const participantIds = Array.from(
        new Set([userId, ...(body.participants || [])])
      );
      // Create conversation
      const conversation = await prismaClient.$transaction(async (tx) => {
        return tx.conversation.create({
          data: {
            type,
            title,
            description,
            avatarUrl: body.avatarUrl,
            createdByUserId: userId,
            directKey,
            participants: {
              create: participantIds.map(id => ({
                userId: id,
                role: id === userId ? ParticipantRole.ADMIN : ParticipantRole.MEMBER
              }))
            }
          }
        })
      });
      console.log({ conversation });
      /**
       * 🔥 Emit socket event to participants
       * io.to(`user:${participantId}`).emit("conversation:created", conversation);
       */

      res.status(200).json({
        status: "success",
        message: "Conversation created successfully",
      });
    } catch (error) {
      next(error);
    }
  }
}

export const conversationController = new ConversationController();
