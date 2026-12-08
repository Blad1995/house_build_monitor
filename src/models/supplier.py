from pydantic import BaseModel, EmailStr, Field, HttpUrl


class Supplier(BaseModel):
    id: int
    name: str = Field(max_length=200)
    email: EmailStr
    telephone: str | None = Field(default=None, max_length=50)
    website: HttpUrl | None = Field(default=None)
    bank_account_number: str = Field(max_length=50)


class NewSupplier(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    telephone: str | None = Field(default=None, max_length=50)
    website: HttpUrl | None = Field(default=None)
    bank_account_number: str = Field(min_length=1, max_length=50)


class SupplierUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    email: EmailStr | None = None
    telephone: str | None = Field(default=None, max_length=50)
    website: HttpUrl | None = None
    bank_account_number: str | None = Field(default=None, min_length=1, max_length=50)
