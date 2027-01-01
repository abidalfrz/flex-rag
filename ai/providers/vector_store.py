from langchain_pinecone import PineconeVectorStore
from pinecone import Pinecone


def create_pinecone_index(settings):
    pinecone_client = Pinecone(api_key=settings.pinecone_api_key)
    return pinecone_client.Index(settings.pinecone_index_name)


def create_vectorstore_factory(pinecone_index, embeddings):
    def create_vectorstore(namespace):
        return PineconeVectorStore(index=pinecone_index, embedding=embeddings, namespace=namespace)

    return create_vectorstore
