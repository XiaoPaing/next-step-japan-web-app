"""Admin side of the catalog: saving changes through review (HLD flow F7).

    New record ............ saved as a draft (students can't see it)
    Edit a draft .......... saved directly (still hidden, nothing to review)
    Edit a published one .. NOT saved: one change proposal per changed field,
                            approved or rejected in "Review changes" (step 1.9)

Every action is written to the audit log.
"""
