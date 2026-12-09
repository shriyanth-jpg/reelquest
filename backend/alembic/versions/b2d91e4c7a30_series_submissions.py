"""Add community series pitches."""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "b2d91e4c7a30"
down_revision: Union[str, None] = "4a6d3c2f1b90"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "series_submissions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("creator_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=160), nullable=False),
        sa.Column("logline", sa.String(length=240), nullable=False),
        sa.Column("synopsis", sa.Text(), nullable=False),
        sa.Column("genre", sa.String(length=60), nullable=False),
        sa.Column("poster_url", sa.String(length=512), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["creator_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_series_submissions_id", "series_submissions", ["id"])
    op.create_index("ix_series_submissions_creator_id", "series_submissions", ["creator_id"])
    op.create_index("ix_series_submissions_title", "series_submissions", ["title"])


def downgrade() -> None:
    op.drop_table("series_submissions")
