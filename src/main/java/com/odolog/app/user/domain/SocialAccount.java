package com.odolog.app.user.domain;

import com.odolog.app.common.domain.BaseTimeEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

/**
 * 외부 로그인과 우리 계정의 연결. 연결 뒤에는 이메일이 아니라 그쪽 회원번호로 찾음
 * 사용자가 지워지면 DB 가 함께 지움(ON DELETE CASCADE)
 */
@Entity
@Table(
        name = "social_accounts",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_social_accounts_provider_user_id",
                        columnNames = {"provider", "provider_user_id"}),
                @UniqueConstraint(name = "uk_social_accounts_user_provider", columnNames = {"user_id", "provider"})
        })
public class SocialAccount extends BaseTimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    @JoinColumn(name = "user_id", nullable = false, foreignKey = @ForeignKey(name = "fk_social_accounts_user"))
    private User user;

    @Convert(converter = SocialProvider.Converter.class)
    @Column(nullable = false, updatable = false, length = 20)
    private SocialProvider provider;

    /** 그쪽 회원번호. 대소문자 구분(utf8mb4_bin). 카카오는 숫자지만 다른 곳은 문자열 */
    @Column(name = "provider_user_id", nullable = false, updatable = false, length = 255,
            columnDefinition = "varchar(255) character set utf8mb4 collate utf8mb4_bin")
    private String providerUserId;

    protected SocialAccount() {
    }

    public SocialAccount(User user, SocialProvider provider, String providerUserId) {
        this.user = user;
        this.provider = provider;
        this.providerUserId = providerUserId;
    }

    public Long getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public SocialProvider getProvider() {
        return provider;
    }

    public String getProviderUserId() {
        return providerUserId;
    }
}
