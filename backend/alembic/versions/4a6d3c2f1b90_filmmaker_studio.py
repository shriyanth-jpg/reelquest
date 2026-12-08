"""Add short films and critic ratings."""
from alembic import op
import sqlalchemy as sa

revision = "4a6d3c2f1b90"
down_revision = "e7feea6eac4c"
branch_labels = None
depends_on = None

def upgrade():
    op.create_table("short_films",
        sa.Column("id",sa.Integer(),primary_key=True),
        sa.Column("creator_id",sa.Integer(),sa.ForeignKey("users.id",ondelete="CASCADE"),nullable=False),
        sa.Column("title",sa.String(160),nullable=False),
        sa.Column("logline",sa.String(240),nullable=False),
        sa.Column("synopsis",sa.Text(),nullable=False),
        sa.Column("video_url",sa.String(1000),nullable=False),
        sa.Column("genre",sa.String(60),nullable=False),
        sa.Column("created_at",sa.DateTime(timezone=True),nullable=False))
    op.create_index("ix_short_films_id","short_films",["id"])
    op.create_index("ix_short_films_creator_id","short_films",["creator_id"])
    op.create_table("film_critiques",
        sa.Column("id",sa.Integer(),primary_key=True),
        sa.Column("film_id",sa.Integer(),sa.ForeignKey("short_films.id",ondelete="CASCADE"),nullable=False),
        sa.Column("critic_id",sa.Integer(),sa.ForeignKey("users.id",ondelete="CASCADE"),nullable=False),
        sa.Column("rating",sa.Integer(),nullable=False),
        sa.Column("critique",sa.Text(),nullable=False),
        sa.Column("created_at",sa.DateTime(timezone=True),nullable=False),
        sa.UniqueConstraint("film_id","critic_id",name="uq_film_critique_author"),
        sa.CheckConstraint("rating >= 1 AND rating <= 10",name="ck_film_critique_rating"))
    op.create_index("ix_film_critiques_id","film_critiques",["id"])
    op.create_index("ix_film_critiques_film_id","film_critiques",["film_id"])
    op.create_index("ix_film_critiques_critic_id","film_critiques",["critic_id"])

def downgrade():
    op.drop_table("film_critiques")
    op.drop_table("short_films")
