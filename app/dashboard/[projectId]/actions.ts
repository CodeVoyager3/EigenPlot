'use server'

import { db } from '@/lib/db'
import { revalidatePath } from 'next/cache'
import { auth } from '@clerk/nextjs/server'

export async function addEquationAction(
  projectId: string,
  expression: string,
  color: string
) {
  const { userId } = await auth()
  if (!userId) return { error: 'Unauthorized' }

  try {
    const project = await db.project.findUnique({
      where: { id: projectId, userId },
    })

    if (!project) return { error: 'Project not found or unauthorized' }

    const newEquation = await db.equation.create({
      data: {
        projectId,
        expression,
        color,
        visible: true,
      },
    })

    revalidatePath(`/dashboard/${projectId}`)
    return { data: newEquation }
  } catch (e) {
    console.error('Database Error:', e)
    return { error: 'Failed to create equation' }
  }
}

export async function removeEquationAction(equationId: string) {
  const { userId } = await auth()
  if (!userId) return { error: 'Unauthorized' }

  try {
    const equation = await db.equation.findUnique({
      where: { id: equationId },
      include: { project: true },
    })

    if (!equation || equation.project.userId !== userId) {
      return { error: 'Unauthorized' }
    }

    await db.equation.delete({
      where: { id: equationId },
    })

    revalidatePath(`/dashboard/${equation.projectId}`)
    return { success: true }
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to remove equation' }
  }
}

export async function toggleVisibilityAction(equationId: string, visible: boolean) {
  const { userId } = await auth()
  if (!userId) return { error: 'Unauthorized' }

  try {
    const equation = await db.equation.findUnique({
      where: { id: equationId },
      include: { project: true },
    })

    if (!equation || equation.project.userId !== userId) {
      return { error: 'Unauthorized' }
    }

    await db.equation.update({
      where: { id: equationId },
      data: { visible },
    })

    revalidatePath(`/dashboard/${equation.projectId}`)
    return { success: true }
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to toggle visibility' }
  }
}

export async function updateEquationAction(equationId: string, expression: string) {
  const { userId } = await auth()
  if (!userId) return { error: 'Unauthorized' }

  try {
    const equation = await db.equation.findUnique({
      where: { id: equationId },
      include: { project: true },
    })

    if (!equation || equation.project.userId !== userId) {
      return { error: 'Unauthorized' }
    }

    await db.equation.update({
      where: { id: equationId },
      data: { expression },
    })

    revalidatePath(`/dashboard/${equation.projectId}`)
    return { success: true }
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to update equation' }
  }
}

export async function updateEquationColorAction(equationId: string, color: string) {
  const { userId } = await auth()
  if (!userId) return { error: 'Unauthorized' }

  try {
    const equation = await db.equation.findUnique({
      where: { id: equationId },
      include: { project: true },
    })

    if (!equation || equation.project.userId !== userId) {
      return { error: 'Unauthorized' }
    }

    await db.equation.update({
      where: { id: equationId },
      data: { color },
    })

    revalidatePath(`/dashboard/${equation.projectId}`)
    return { success: true }
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to update equation color' }
  }
}

export async function updateProjectViewportAction(
  projectId: string,
  viewport: { xMin: number; xMax: number; yMin: number; yMax: number }
) {
  const { userId } = await auth()
  if (!userId) return { error: 'Unauthorized' }

  try {
    await db.project.updateMany({
      where: { id: projectId, userId },
      data: {
        data: { viewport },
      },
    })

    return { success: true }
  } catch (e: unknown) {
    return { error: e instanceof Error ? e.message : 'Failed to save viewport' }
  }
}

function fallbackInterpretPrompt(prompt: string): string[] {
  const p = prompt.toLowerCase()
  if (p.includes('damped') || p.includes('harmonic') || p.includes('oscillator')) {
    if (p.includes('envelope')) {
      return ['exp(-0.2*x) * cos(4*x)', 'exp(-0.2*x)', '-exp(-0.2*x)']
    }
    return ['exp(-0.2*x) * cos(4*x)']
  }
  if (p.includes('heart')) {
    return ['(x^2 + y^2 - 1)^3 - x^2 * y^3 = 0']
  }
  if (p.includes('circle')) {
    return ['x^2 + y^2 = 16']
  }
  if (p.includes('ellipse')) {
    return ['x^2 / 16 + y^2 / 9 = 1']
  }
  if (p.includes('hyperbola')) {
    return ['x^2 / 4 - y^2 / 4 = 1']
  }
  if (p.includes('gaussian') || p.includes('bell') || p.includes('normal')) {
    return ['exp(-x^2 / 2)']
  }
  if (p.includes('sigmoid') || p.includes('logistic')) {
    return ['1 / (1 + exp(-x))']
  }
  if (p.includes('sine') || p.includes('sin')) {
    return ['sin(x)']
  }
  if (p.includes('cosine') || p.includes('cos')) {
    return ['cos(x)']
  }
  if (p.includes('parabola') || p.includes('quadratic')) {
    return ['x^2 - 4']
  }
  if (p.includes('cubic')) {
    return ['x^3 - 3*x']
  }
  return [prompt.trim()]
}

export async function interpretMathPromptAction(
  prompt: string
): Promise<{ expressions: string[]; error?: string }> {
  const trimmed = prompt.trim()
  if (!trimmed) {
    return { expressions: [], error: 'Prompt is empty' }
  }

  const groqKey = process.env.GROQ_API_KEY
  if (groqKey) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'Convert the user math prompt into a JSON object {"expressions": string[]} of mathjs-compatible 2D explicit (f(x) without "y=") or implicit ("lhs = rhs") equations using x and y. Return only valid JSON.',
            },
            { role: 'user', content: trimmed },
          ],
        }),
      })

      if (response.ok) {
        const json = (await response.json()) as {
          choices?: { message?: { content?: string } }[]
        }
        const content = json.choices?.[0]?.message?.content
        if (content) {
          const parsed = JSON.parse(content) as { expressions?: unknown }
          if (Array.isArray(parsed.expressions)) {
            const valid = parsed.expressions.filter(
              (item): item is string => typeof item === 'string' && item.trim().length > 0
            )
            if (valid.length > 0) {
              return { expressions: valid }
            }
          }
        }
      }
    } catch (e) {
      console.error('AI prompt interpretation failed, using fallback:', e)
    }
  }

  return { expressions: fallbackInterpretPrompt(trimmed) }
}
