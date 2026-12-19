import { ProjectRepository } from "../repositories/projectRepository";
import { PhoneNumberRepository } from "../repositories/phoneNumberRepository";
import { Project, PhoneNumber } from "@/shared/types";
import crypto from "crypto";

export class ProjectService {
  private repo = new ProjectRepository();
  private phoneRepo = new PhoneNumberRepository();

  async listProjects(): Promise<Project[]> {
    return await this.repo.findAll();
  }

  async createProject(data: {
    name: string;
    description?: string | null;
    callbackUrl?: string | null;
    eventTypes?: string[];
    status?: "active" | "inactive" | "archived";
    phoneNumberId?: string | null;
    newPhoneNumber?: string | null;
    verifiedName?: string | null;
  }): Promise<Project> {
    // 1. Validate that the phone number is not already assigned to another project
    if (data.phoneNumberId) {
      const assignments = await this.phoneRepo.getProjectAssignments();
      const existingAssignment = assignments.get(data.phoneNumberId);
      if (existingAssignment && existingAssignment.projectId) {
        const existingProject = await this.repo.findById(existingAssignment.projectId);
        if (existingProject && existingProject.status !== "archived") {
          const err: any = new Error(
            `Phone number is already assigned to project "${existingAssignment.projectName || existingProject.name}" (${existingAssignment.projectId}). Each phone number can only belong to one project.`
          );
          err.code = "PHONE_NUMBER_ALREADY_ASSIGNED";
          err.status = 409;
          throw err;
        }
      }
    }

    if (data.newPhoneNumber) {
      const existing = await this.phoneRepo.findByNumberOrId(data.newPhoneNumber);
      if (existing && existing.projectId) {
        const existingProject = await this.repo.findById(existing.projectId);
        if (existingProject && existingProject.status !== "archived") {
          const err: any = new Error(
            `Phone number "${data.newPhoneNumber}" is already assigned to project "${existing.projectName || existingProject.name}" (${existing.projectId}). Each phone number can only belong to one project.`
          );
          err.code = "PHONE_NUMBER_ALREADY_ASSIGNED";
          err.status = 409;
          throw err;
        }
      }
    }

    const slug = data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const projectId = `proj_${slug}_${Math.random().toString(36).substring(2, 6)}`;
    const secret = `whsec_live_${crypto.randomBytes(16).toString("hex")}`;

    const project = await this.repo.create({
      projectId,
      name: data.name,
      slug,
      description: data.description || null,
      status: data.status || "active",
      callbackUrl: data.callbackUrl || null,
      eventTypes: data.eventTypes || ["message.received"],
      webhookSigningSecret: secret,
      totalMessages: 0,
      phoneNumbersCount: 0,
    });

    // Handle Phone Number mapping
    if (data.phoneNumberId) {
      await this.phoneRepo.assignToProject(data.phoneNumberId, projectId, data.name);
    } else if (data.newPhoneNumber) {
      const newPhone: PhoneNumber = {
        phoneNumberId: `phone_${Date.now()}`,
        wabaId: "waba_central_production",
        wabaName: "Engine Central WABA",
        displayPhoneNumber: data.newPhoneNumber,
        verifiedName: data.verifiedName || data.name,
        qualityRating: "GREEN",
        codeVerificationStatus: "VERIFIED",
        messagingLimitTier: "TIER_100K",
        status: "CONNECTED",
        isDefault: true,
        projectId: project.projectId,
        projectName: project.name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await this.phoneRepo.create(newPhone);
    }

    return project;
  }

  async updateProject(projectId: string, partial: Partial<Project>): Promise<Project | null> {
    return await this.repo.update(projectId, partial);
  }

  async softDeleteProject(projectId: string): Promise<Project | null> {
    return await this.repo.softDelete(projectId);
  }
}
