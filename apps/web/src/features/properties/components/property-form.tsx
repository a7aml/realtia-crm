"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { SubmitButton } from "@/features/auth/components/submit-button";
import { useOwnerList } from "@/features/owners/hooks/use-owners";
import { describePropertyError, publishProblems } from "../error-messages";
import { useCreateProperty, useUpdateProperty } from "../hooks/use-properties";
import {
  type PropertyFormValues,
  propertyFormSchema,
} from "../schemas/property-schema";
import {
  LISTING_TYPE_LABELS,
  PROPERTY_TYPE_LABELS,
  type PropertyDetail,
  type PropertyInput,
} from "../types";
import {
  FormSection,
  SelectInput,
  TextArea,
  TextInput,
} from "./property-form-fields";

const MAX_OWNERS = 100;

const EMPTY: PropertyFormValues = {
  ownerId: "",
  listingType: "SALE",
  propertyType: "CONDO",
  title: "",
  description: "",
  price: "",
  currency: "SGD",
  addressLine: "",
  district: "",
  city: "Singapore",
  postalCode: "",
  country: "SG",
  bedrooms: "",
  bathrooms: "",
  sizeSqm: "",
  yearBuilt: "",
  features: "",
};

const toText = (value: string | number | null) =>
  value === null ? "" : String(value);

function toValues(property: PropertyDetail | undefined): PropertyFormValues {
  if (!property) return EMPTY;
  return {
    ownerId: property.owner?.id ?? "",
    listingType: property.listingType,
    propertyType: property.propertyType,
    title: property.title,
    description: property.description ?? "",
    price: String(Number(property.price.amount)),
    currency: property.price.currency,
    addressLine: property.addressLine,
    district: property.district ?? "",
    city: property.city,
    postalCode: property.postalCode ?? "",
    country: property.country,
    bedrooms: toText(property.bedrooms),
    bathrooms: toText(property.bathrooms),
    sizeSqm: property.sizeSqm ? String(Number(property.sizeSqm)) : "",
    yearBuilt: toText(property.yearBuilt),
    features: property.features.join(", "),
  };
}

const orNull = (value: string) => value.trim() || null;
const numberOrNull = (value: string) => (value === "" ? null : Number(value));

function toInput(values: PropertyFormValues): PropertyInput {
  return {
    ownerId: values.ownerId,
    listingType: values.listingType,
    propertyType: values.propertyType,
    title: values.title,
    description: orNull(values.description),
    price: values.price,
    currency: values.currency.toUpperCase(),
    addressLine: values.addressLine,
    district: orNull(values.district),
    city: values.city,
    postalCode: orNull(values.postalCode),
    country: values.country.toUpperCase(),
    bedrooms: numberOrNull(values.bedrooms),
    bathrooms: numberOrNull(values.bathrooms),
    sizeSqm: orNull(values.sizeSqm),
    yearBuilt: numberOrNull(values.yearBuilt),
    features: values.features
      .split(",")
      .map((feature) => feature.trim())
      .filter(Boolean),
  };
}

const itemsOf = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

/** Create a listing, or edit one (only the fields that changed are sent). */
export function PropertyForm({ property }: { property?: PropertyDetail }) {
  const router = useRouter();
  const isEdit = property !== undefined;
  const form = useForm<PropertyFormValues>({
    resolver: zodResolver(propertyFormSchema),
    defaultValues: toValues(property),
  });
  const owners = useOwnerList({
    page: 1,
    pageSize: MAX_OWNERS,
    search: "",
    type: "ALL",
    agentId: "ALL",
    sort: "name",
    order: "asc",
  });
  const create = useCreateProperty();
  const update = useUpdateProperty(property?.id ?? "");
  const mutation = isEdit ? update : create;
  const bits = {
    register: form.register,
    control: form.control,
    errors: form.formState.errors,
  };
  const ownerItems = (owners.data?.items ?? []).map((owner) => ({
    value: owner.id,
    label: `${owner.firstName} ${owner.lastName}`,
  }));
  const problems = publishProblems(mutation.error);

  const submit = form.handleSubmit((values) => {
    const input = toInput(values);
    if (!isEdit) {
      create.mutate(input, {
        onSuccess: (created) => {
          toast.success("Draft created. Add photos to publish it.");
          if (created) router.push(`/properties/${created.id}`);
        },
      });
      return;
    }
    const dirty = form.formState.dirtyFields;
    const changes = Object.fromEntries(
      Object.entries(input).filter(
        ([field]) => dirty[field as keyof PropertyFormValues],
      ),
    );
    update.mutate(changes, {
      onSuccess: () => {
        toast.success("Listing updated");
        router.push(`/properties/${property.id}`);
      },
    });
  });

  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex max-w-3xl flex-col gap-10"
    >
      {mutation.error && problems.length === 0 && (
        <FormError error={describePropertyError(mutation.error)} />
      )}
      {problems.length > 0 && (
        <FormError
          error={{
            message: `This listing is live, so it must keep: ${problems.join(" ")}`,
          }}
        />
      )}
      <FormSection title="Owner and type">
        <SelectInput
          form={bits}
          name="ownerId"
          label="Owner"
          items={ownerItems}
          placeholder={owners.isLoading ? "Loading owners…" : "Choose an owner"}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            form={bits}
            name="listingType"
            label="Listing"
            items={itemsOf(LISTING_TYPE_LABELS)}
          />
          <SelectInput
            form={bits}
            name="propertyType"
            label="Property type"
            items={itemsOf(PROPERTY_TYPE_LABELS)}
          />
        </div>
      </FormSection>
      <FormSection title="Listing">
        <TextInput form={bits} name="title" label="Title" />
        <TextArea
          form={bits}
          name="description"
          label="Description (optional)"
        />
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <TextInput
            form={bits}
            name="price"
            label="Price"
            inputMode="decimal"
            hint="For rentals, the monthly rent."
          />
          <TextInput form={bits} name="currency" label="Currency" />
        </div>
      </FormSection>
      <FormSection title="Location">
        <TextInput form={bits} name="addressLine" label="Address" />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            form={bits}
            name="district"
            label="District"
            hint="Needed to publish."
          />
          <TextInput
            form={bits}
            name="postalCode"
            label="Postal code (optional)"
            inputMode="numeric"
          />
          <TextInput form={bits} name="city" label="City" />
          <TextInput form={bits} name="country" label="Country code" />
        </div>
      </FormSection>
      <FormSection title="Details (optional)">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            form={bits}
            name="bedrooms"
            label="Bedrooms"
            inputMode="numeric"
          />
          <TextInput
            form={bits}
            name="bathrooms"
            label="Bathrooms"
            inputMode="numeric"
          />
          <TextInput
            form={bits}
            name="sizeSqm"
            label="Size (m²)"
            inputMode="decimal"
          />
          <TextInput
            form={bits}
            name="yearBuilt"
            label="Year built"
            inputMode="numeric"
          />
        </div>
        <TextInput
          form={bits}
          name="features"
          label="Features"
          hint="Separate with commas, e.g. Pool, Gym, Balcony."
        />
      </FormSection>
      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          render={
            <Link
              href={isEdit ? `/properties/${property.id}` : "/properties"}
            />
          }
        >
          Cancel
        </Button>
        <SubmitButton isPending={mutation.isPending}>
          {isEdit ? "Save changes" : "Create draft"}
        </SubmitButton>
      </div>
    </form>
  );
}
