'use server'

import { db } from '@/lib/db' // Your Prisma client
import { revalidatePath } from 'next/cache'
import { auth } from '@clerk/nextjs/server'

export async function addEquationAction(projectId: string, expression: string, color: string) {
    const { userId } = await auth()
    if (!userId) return { error: 'Unauthorized' }

    try {
        // 1. Verify user owns the project
        const project = await db.project.findUnique({
            where: { id: projectId, userId }
        })

        if (!project) return { error: 'Project not found or unauthorized' }

        // 2. Create the equation
        const newEquation = await db.equation.create({
            data: {
                projectId,
                expression,
                color,
                visible: true
            }
        })

        revalidatePath(`/dashboard/${projectId}`)
        return { data: newEquation }
    } catch (e: any) {
        console.error("Database Error:", e)
        return { error: 'Failed to create equation' }
    }
}

export async function removeEquationAction(equationId: string) {
    const { userId } = await auth()
    if (!userId) return { error: 'Unauthorized' }

    try {
        // 1. Verify ownership via the relation
        const equation = await db.equation.findUnique({
            where: { id: equationId },
            include: { project: true }
        })

        if (!equation || equation.project.userId !== userId) {
            return { error: 'Unauthorized' }
        }

        // 2. Delete
        await db.equation.delete({
            where: { id: equationId }
        })

        revalidatePath(`/dashboard/${equation.projectId}`)
        return { success: true }
    } catch (e: any) {
        return { error: e.message }
    }
}

export async function toggleVisibilityAction(equationId: string, visible: boolean) {
    const { userId } = await auth()
    if (!userId) return { error: 'Unauthorized' }

    try {
        const equation = await db.equation.findUnique({
            where: { id: equationId },
            include: { project: true }
        })

        if (!equation || equation.project.userId !== userId) {
            return { error: 'Unauthorized' }
        }

        await db.equation.update({
            where: { id: equationId },
            data: { visible }
        })

        revalidatePath(`/dashboard/${equation.projectId}`)
        return { success: true }
    } catch (e: any) {
        return { error: e.message }
    }

}


export async function updateEquationAction(equationId: string, expression: string) {
    const { userId } = await auth()
    if (!userId) return { error: 'Unauthorized' }

    try {
        const equation = await db.equation.findUnique({
            where: { id: equationId },
            include: { project: true }
        })

        if (!equation || equation.project.userId !== userId) {
            return { error: 'Unauthorized' }
        }

        await db.equation.update({
            where: { id: equationId },
            data: { expression }
        })

        revalidatePath(`/dashboard/${equation.projectId}`)
        return { success: true }
    } catch (e: any) {
        return { error: e.message }
    }
}