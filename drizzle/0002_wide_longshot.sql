ALTER TABLE "questions" DROP CONSTRAINT "slot_range";--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "slot_range" CHECK ("questions"."slot" BETWEEN 1 AND 5);